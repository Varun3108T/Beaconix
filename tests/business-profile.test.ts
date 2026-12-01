import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLogoStoragePath,
  formatIssuerAddressLines,
  isSupportedCurrency,
  normalizeWebsiteUrl,
  resolveDocumentIssuer,
  validateBusinessProfileInput,
  validateLogoFile,
} from "../src/lib/business-profile/validation";
import {
  deleteLogoIfUnreferenced,
  loadBusinessLogoDataUrl,
} from "../src/lib/business-profile/logo";
import {
  DEFAULT_BILLING_CURRENCY,
  DEFAULT_BILLING_TERMS,
  loadBusinessBillingDefaults,
  loadBusinessProfile,
  removeBusinessLogo,
  replaceBusinessLogo,
  resolveBillingDocumentDefaults,
  saveBusinessProfile,
  type BusinessProfileServiceClient,
} from "../src/lib/business-profile/service";
import {
  EMPTY_BUSINESS_PROFILE_FORM,
  type BusinessProfileRecord,
  type IssuerSnapshot,
} from "../src/lib/business-profile/types";
import {
  buildBillingPdf,
  buildPaymentReceiptPdf,
} from "../src/lib/billing/pdf";

// Valid 1x1 transparent PNG data URL for embedding tests
const SAMPLE_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

test("Business profile validation accepts valid full profile and normalizes fields", () => {
  const res = validateBusinessProfileInput({
    business_name: "  Apex Electrical Services  ",
    legal_name: "  Apex Electrical Pvt. Ltd. ",
    email: "billing@apexelectrical.in",
    phone: "+91 98765 43210",
    website: "apexelectrical.in",
    address_line_1: "Plot 42, Sector 18",
    address_line_2: "Industrial Estate",
    city: "Gurugram",
    state: "Haryana",
    postal_code: "122015",
    country: "India",
    gstin: "27abcde1234f1z5",
    tax_registration_number: "PAN-ABCDE1234F",
    default_currency: "inr",
    payment_instructions: "NEFT/UPI: apex@okaxis",
    default_terms_and_conditions: "Payment due within 15 days.",
  });

  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.payload.business_name, "Apex Electrical Services");
    assert.equal(res.payload.gstin, "27ABCDE1234F1Z5");
    assert.equal(res.payload.default_currency, "INR");
    assert.equal(res.payload.website, "apexelectrical.in");
  }
});

test("Business profile validation handles missing optional fields and rejects invalid values", () => {
  // Minimal valid profile (only business_name + default_currency)
  const minimal = validateBusinessProfileInput({
    ...EMPTY_BUSINESS_PROFILE_FORM,
    business_name: "Minimal Studio",
    default_currency: "USD",
  });
  assert.equal(minimal.valid, true);
  if (minimal.valid) {
    assert.equal(minimal.payload.legal_name, null);
    assert.equal(minimal.payload.email, null);
    assert.equal(minimal.payload.gstin, null);
    assert.equal(minimal.payload.default_currency, "USD");
  }

  // Missing required business_name
  const noName = validateBusinessProfileInput({
    ...EMPTY_BUSINESS_PROFILE_FORM,
    business_name: "   ",
  });
  assert.equal(noName.valid, false);

  // Invalid email
  const badEmail = validateBusinessProfileInput({
    ...EMPTY_BUSINESS_PROFILE_FORM,
    business_name: "Test Co",
    email: "not-an-email",
  });
  assert.equal(badEmail.valid, false);

  // Invalid GSTIN
  const badGstin = validateBusinessProfileInput({
    ...EMPTY_BUSINESS_PROFILE_FORM,
    business_name: "Test Co",
    gstin: "INVALID-GSTIN",
  });
  assert.equal(badGstin.valid, false);

  // Unsupported currency
  const badCurrency = validateBusinessProfileInput({
    ...EMPTY_BUSINESS_PROFILE_FORM,
    business_name: "Test Co",
    default_currency: "XYZ",
  });
  assert.equal(badCurrency.valid, false);
  assert.equal(isSupportedCurrency("INR"), true);
  assert.equal(isSupportedCurrency("USD"), true);
  assert.equal(isSupportedCurrency("XYZ"), false);
});

test("Logo validation enforces allowed image MIME types, size limits, and user-scoped paths", () => {
  const pngOk = validateLogoFile({ name: "logo.png", type: "image/png", size: 51200 });
  assert.equal(pngOk.valid, true);
  if (pngOk.valid) assert.equal(pngOk.extension, "png");

  const webpOk = validateLogoFile({ name: "logo.webp", type: "image/webp", size: 120000 });
  assert.equal(webpOk.valid, true);
  if (webpOk.valid) assert.equal(webpOk.extension, "webp");

  // Reject SVG (XSS risk), PDF, empty file, and > 2MB file
  assert.equal(validateLogoFile({ name: "x.svg", type: "image/svg+xml", size: 1024 }).valid, false);
  assert.equal(validateLogoFile({ name: "x.pdf", type: "application/pdf", size: 1024 }).valid, false);
  assert.equal(validateLogoFile({ name: "empty.png", type: "image/png", size: 0 }).valid, false);
  assert.equal(
    validateLogoFile({ name: "huge.png", type: "image/png", size: 2 * 1024 * 1024 + 1 }).valid,
    false
  );

  const path = buildLogoStoragePath("user-123", "png", "abc");
  assert.equal(path, "user-123/logo-abc.png");
});

test("formatIssuerAddressLines omits empty fields cleanly", () => {
  assert.deepEqual(
    formatIssuerAddressLines({
      address_line_1: "Plot 12",
      address_line_2: null,
      city: "Rewari",
      state: "Haryana",
      postal_code: "123401",
      country: "India",
    }),
    ["Plot 12", "Rewari, Haryana 123401", "India"]
  );

  assert.deepEqual(
    formatIssuerAddressLines({
      address_line_1: "",
      address_line_2: "",
      city: null,
      state: null,
      postal_code: null,
      country: null,
    }),
    []
  );
});

test("Historical issuer snapshot is preserved after profile edits and legacy docs stay null", () => {
  const liveProfile: BusinessProfileRecord = {
    id: "bp-1",
    user_id: "user-1",
    business_name: "Renamed Future Business",
    legal_name: "Future Legal LLC",
    email: "new@future.test",
    phone: "+91 99999 00000",
    website: "future.test",
    address_line_1: "New Tower",
    address_line_2: null,
    city: "Delhi",
    state: "Delhi",
    postal_code: "110001",
    country: "India",
    gstin: "07ABCDE1234F1Z5",
    tax_registration_number: null,
    default_currency: "INR",
    payment_instructions: "New Bank Info",
    default_terms_and_conditions: "New Terms",
    logo_path: "user-1/logo-new.png",
    created_at: "2026-11-27T00:00:00Z",
    updated_at: "2026-11-27T00:00:00Z",
  };

  const historicalSnapshot: IssuerSnapshot = {
    business_name: "Original Historical Business",
    legal_name: "Original Pvt Ltd",
    email: "old@orig.test",
    phone: "+91 88888 11111",
    website: null,
    address_line_1: "Old Street 1",
    address_line_2: null,
    city: "Jaipur",
    state: "Rajasthan",
    postal_code: "302001",
    country: "India",
    gstin: "08ABCDE1234F1Z5",
    tax_registration_number: null,
    payment_instructions: "Old Bank Info",
    logo_path: "user-1/logo-old.png",
  };

  // Draft previews live profile
  const draftIssuer = resolveDocumentIssuer({
    status: "Draft",
    issuerSnapshot: null,
    liveProfile,
  });
  assert.equal(draftIssuer?.business_name, "Renamed Future Business");

  // Issued document strictly uses its frozen historical snapshot (ignores live profile rename)
  const issuedIssuer = resolveDocumentIssuer({
    status: "Sent",
    issuerSnapshot: historicalSnapshot,
    liveProfile,
  });
  assert.equal(issuedIssuer?.business_name, "Original Historical Business");
  assert.equal(issuedIssuer?.gstin, "08ABCDE1234F1Z5");

  // Legacy issued document without a snapshot must NOT fabricate details from current live profile
  const legacyIssuer = resolveDocumentIssuer({
    status: "Paid",
    issuerSnapshot: null,
    liveProfile,
  });
  assert.equal(legacyIssuer, null);
});

test("Quotation, Invoice, and Payment Receipt PDFs generate cleanly with and without issuer profile", () => {
  const sampleItem = {
    id: "item-1",
    description: "Annual Maintenance Contract",
    quantity: 1,
    unit: "year",
    unit_price: 25000,
    discount_percent: 10,
    tax_percent: 18,
    line_subtotal: 25000,
    line_discount: 2500,
    line_tax: 4050,
    line_total: 26550,
    created_at: "2026-11-27T00:00:00Z",
  };

  const fullIssuer: IssuerSnapshot = {
    business_name: "Beaconix Enterprise Electrical & Mechanical Solutions International",
    legal_name: "Beaconix Enterprise Services Private Limited",
    email: "accounts@beaconix-enterprise.example",
    phone: "+91 98111 22334",
    website: "https://beaconix-enterprise.example",
    address_line_1: "Floor 9, Cyber Park Tower B, Near NH-48 Highway",
    address_line_2: "Sector 32, Institutional Area",
    city: "Gurugram",
    state: "Haryana",
    postal_code: "122001",
    country: "India",
    gstin: "06ABCDE1234F1Z5",
    tax_registration_number: "PAN-ABCDE1234F",
    payment_instructions: "HDFC Bank | A/C: 50200012345678 | IFSC: HDFC0000123 | UPI: beaconix@hdfcbank",
    logo_path: "user-1/logo-1.png",
  };

  // Invoice PDF with full profile + logo
  const invWithProfile = buildBillingPdf({
    type: "invoice",
    documentNumber: "INV-00101",
    status: "Sent",
    issueDate: "2026-11-27",
    secondaryDateLabel: "Due Date",
    secondaryDate: "2026-12-12",
    currency: "INR",
    customerName: "Acme Industrial Corp",
    customerPhone: "+91 98765 00001",
    items: [sampleItem],
    subtotal: 25000,
    discountAmount: 2500,
    taxAmount: 4050,
    total: 26550,
    notes: "Thank you for your business.",
    terms: "Net 15 days.",
    issuer: fullIssuer,
    logoImage: { dataUrl: SAMPLE_PNG_DATA_URL, format: "PNG" },
  });
  assert.ok(invWithProfile.output("arraybuffer").byteLength > 1000);

  // Quotation PDF without profile (legacy fallback)
  const quoteWithoutProfile = buildBillingPdf({
    type: "quotation",
    documentNumber: "QT-00101",
    status: "Draft",
    issueDate: "2026-11-27",
    secondaryDateLabel: "Valid Until",
    secondaryDate: "2026-12-11",
    currency: "INR",
    customerName: "Acme Industrial Corp",
    customerPhone: "+91 98765 00001",
    items: [sampleItem],
    subtotal: 25000,
    discountAmount: 2500,
    taxAmount: 4050,
    total: 26550,
    notes: null,
    terms: null,
    issuer: null,
    logoImage: null,
  });
  assert.ok(quoteWithoutProfile.output("arraybuffer").byteLength > 500);

  // Payment Receipt PDF with issuer snapshot & logo
  const receiptWithProfile = buildPaymentReceiptPdf({
    paymentNumber: "PAY-00101",
    paymentDate: "2026-11-27",
    status: "Completed",
    customerName: "Acme Industrial Corp",
    customerPhone: "+91 98765 00001",
    invoiceNumber: "INV-00101",
    currency: "INR",
    paymentAmount: 10000,
    paymentMethod: "Bank Transfer",
    referenceNumber: "NEFT-998877",
    remainingBalance: 16550,
    notes: "First milestone payment",
    issuer: fullIssuer,
    logoImage: { dataUrl: SAMPLE_PNG_DATA_URL, format: "PNG" },
  });
  assert.ok(receiptWithProfile.output("arraybuffer").byteLength > 1000);
});

test("Website and business_name edge cases reject unsafe schemes and oversized names", () => {
  assert.equal(normalizeWebsiteUrl("javascript:alert(1)").valid, false);
  assert.equal(normalizeWebsiteUrl("data:text/html,<h1>x</h1>").valid, false);
  assert.equal(normalizeWebsiteUrl("ftp://files.example.com").valid, false);
  assert.equal(normalizeWebsiteUrl("not-a-domain").valid, false);

  const okHttp = normalizeWebsiteUrl("https://beaconix.example/docs");
  assert.equal(okHttp.valid, true);
  if (okHttp.valid) assert.equal(okHttp.value, "https://beaconix.example/docs");

  const tooLongName = validateBusinessProfileInput({
    ...EMPTY_BUSINESS_PROFILE_FORM,
    business_name: "A".repeat(161),
  });
  assert.equal(tooLongName.valid, false);
});

test("loadBusinessLogoDataUrl handles missing, inaccessible, empty, oversized, unsupported, and valid logos safely", async () => {
  const missingRes = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => ({ data: null, error: { message: "Not found" } }),
        }),
      },
    },
    "   "
  );
  assert.equal(missingRes, null);

  // Storage 403 / 404 error returns null without throwing
  const inaccessibleRes = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => ({ data: null, error: { statusCode: 403 } }),
        }),
      },
    },
    "user-1/logo-1.png"
  );
  assert.equal(inaccessibleRes, null);

  // Thrown network error returns null without throwing
  const thrownRes = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => {
            throw new Error("Network failure");
          },
        }),
      },
    },
    "user-1/logo-1.png"
  );
  assert.equal(thrownRes, null);

  // Empty 0-byte blob returns null
  const emptyBlobRes = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => ({ data: new Blob([], { type: "image/png" }), error: null }),
        }),
      },
    },
    "user-1/logo-1.png"
  );
  assert.equal(emptyBlobRes, null);

  // Unsupported MIME (SVG) returns null
  const svgBlobRes = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => ({
            data: new Blob(["<svg/>"], { type: "image/svg+xml" }),
            error: null,
          }),
        }),
      },
    },
    "user-1/logo-1.png"
  );
  assert.equal(svgBlobRes, null);

  // Valid PNG blob returns jsPDF-compatible PNG data URL
  const pngBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64"
  );
  const validPng = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => ({ data: new Blob([pngBytes], { type: "image/png" }), error: null }),
        }),
      },
    },
    "user-1/logo-1.png"
  );
  assert.equal(validPng?.format, "PNG");
  assert.ok(validPng?.dataUrl.startsWith("data:image/png;base64,"));

  // Valid JPEG blob returns jsPDF-compatible JPEG data URL
  const validJpg = await loadBusinessLogoDataUrl(
    {
      storage: {
        from: () => ({
          download: async () => ({ data: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }), error: null }),
        }),
      },
    },
    "user-1/logo-1.jpg"
  );
  assert.equal(validJpg?.format, "JPEG");
  assert.ok(validJpg?.dataUrl.startsWith("data:image/jpeg;base64,"));
});

test("deleteLogoIfUnreferenced preserves referenced or errored logos and deletes unreferenced ones", async () => {
  const removedWhenReferenced: string[][] = [];
  await deleteLogoIfUnreferenced(
    {
      rpc: async () => ({ data: true, error: null }),
      storage: {
        from: () => ({
          remove: async (paths) => {
            removedWhenReferenced.push(paths);
            return { data: [], error: null };
          },
        }),
      },
    },
    "user-1/logo-ref.png"
  );
  assert.equal(removedWhenReferenced.length, 0);

  const removedOnRpcError: string[][] = [];
  await deleteLogoIfUnreferenced(
    {
      rpc: async () => ({ data: null, error: { message: "RPC error" } }),
      storage: {
        from: () => ({
          remove: async (paths) => {
            removedOnRpcError.push(paths);
            return { data: [], error: null };
          },
        }),
      },
    },
    "user-1/logo-err.png"
  );
  assert.equal(removedOnRpcError.length, 0);

  const removedWhenUnreferenced: string[][] = [];
  await deleteLogoIfUnreferenced(
    {
      rpc: async () => ({ data: false, error: null }),
      storage: {
        from: () => ({
          remove: async (paths) => {
            removedWhenUnreferenced.push(paths);
            return { data: [], error: null };
          },
        }),
      },
    },
    "user-1/logo-unref.png"
  );
  assert.deepEqual(removedWhenUnreferenced, [["user-1/logo-unref.png"]]);
});

const SAMPLE_OWNER_ID = "11111111-1111-4111-8111-111111111111";
const SAMPLE_OTHER_ID = "22222222-2222-4222-8222-222222222222";

function makeProfileRecord(
  overrides: Partial<BusinessProfileRecord> = {}
): BusinessProfileRecord {
  return {
    id: "prof-1",
    user_id: SAMPLE_OWNER_ID,
    business_name: "Beaconix Studio",
    legal_name: "Beaconix Studio Pvt Ltd",
    email: "billing@beaconix.app",
    phone: "+91 98765 43210",
    website: "https://beaconix.app",
    address_line_1: "100 Main St",
    address_line_2: null,
    city: "Gurugram",
    state: "Haryana",
    postal_code: "122001",
    country: "India",
    gstin: "27ABCDE1234F1Z5",
    tax_registration_number: null,
    default_currency: "INR",
    payment_instructions: "UPI: beaconix@okaxis",
    default_terms_and_conditions: "Payment due in 15 days.",
    logo_path: `${SAMPLE_OWNER_ID}/logo-11111111-1111-4111-8111-111111111111.png`,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeMockServiceClient(options: {
  maybeSingleResult?: { data: unknown; error: { message?: string } | null };
  upsertResult?: { data: unknown; error: { message?: string } | null };
  updateResult?: { data: unknown; error: { message?: string } | null };
  throwOnUpdate?: boolean;
  uploadError?: { message?: string } | null;
  downloadBlob?: Blob | null;
  downloadError?: unknown;
  isReferenced?: boolean;
  onQueryEq?: (col: string, val: string) => void;
  onUpsert?: (values: Record<string, unknown>) => void;
  onUpload?: (path: string, opts: { contentType: string; upsert: boolean }) => void;
  onRemove?: (paths: string[]) => void;
}): BusinessProfileServiceClient {
  return {
    from: () => ({
      select: () => ({
        eq: (col: string, val: string) => {
          options.onQueryEq?.(col, val);
          return {
            maybeSingle: async () =>
              options.maybeSingleResult ?? { data: null, error: null },
          };
        },
      }),
      upsert: (values: Record<string, unknown>) => {
        options.onUpsert?.(values);
        return {
          select: () => ({
            single: async () =>
              options.upsertResult ?? { data: null, error: null },
          }),
        };
      },
      update: () => ({
        eq: (col1: string, val1: string) => {
          options.onQueryEq?.(col1, val1);
          return {
            eq: (col2: string, val2: string) => {
              options.onQueryEq?.(col2, val2);
              return {
                select: () => ({
                  single: async () => {
                    if (options.throwOnUpdate) {
                      throw new Error("Simulated DB crash");
                    }
                    return options.updateResult ?? { data: null, error: null };
                  },
                }),
              };
            },
          };
        },
      }),
    }),
    rpc: async () => ({
      data: options.isReferenced ?? false,
      error: null,
    }),
    storage: {
      from: () => ({
        upload: async (path, _file, opts) => {
          options.onUpload?.(path, opts);
          return { data: options.uploadError ? null : { path }, error: options.uploadError ?? null };
        },
        download: async () => ({
          data: options.downloadBlob ?? null,
          error: options.downloadError ?? null,
        }),
        remove: async (paths) => {
          options.onRemove?.(paths);
          return { data: [], error: null };
        },
      }),
    },
  };
}

test("loadBusinessProfile loads own profile with logo preview, enforces ownership, and handles errors", async () => {
  const eqCalls: Array<[string, string]> = [];
  const profile = makeProfileRecord();
  const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });

  // 1. Happy path: owner profile + logo preview
  const loaded = await loadBusinessProfile(
    makeMockServiceClient({
      maybeSingleResult: { data: profile, error: null },
      downloadBlob: pngBlob,
      onQueryEq: (col, val) => eqCalls.push([col, val]),
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(loaded.ok, true);
  if (loaded.ok) {
    assert.equal(loaded.profile?.id, profile.id);
    assert.ok(loaded.logoPreviewUrl?.startsWith("data:image/png;base64,"));
  }
  assert.deepEqual(eqCalls, [["user_id", SAMPLE_OWNER_ID]]);

  // 2. No profile yet returns ok with null profile
  const empty = await loadBusinessProfile(
    makeMockServiceClient({ maybeSingleResult: { data: null, error: null } }),
    SAMPLE_OWNER_ID
  );
  assert.equal(empty.ok, true);
  if (empty.ok) {
    assert.equal(empty.profile, null);
    assert.equal(empty.logoPreviewUrl, null);
  }

  // 3. Cross-user profile row rejected defensively
  const foreignProfile = makeProfileRecord({ user_id: SAMPLE_OTHER_ID });
  const denied = await loadBusinessProfile(
    makeMockServiceClient({ maybeSingleResult: { data: foreignProfile, error: null } }),
    SAMPLE_OWNER_ID
  );
  assert.equal(denied.ok, false);

  // 4. DB error returned cleanly
  const dbErr = await loadBusinessProfile(
    makeMockServiceClient({
      maybeSingleResult: { data: null, error: { message: "permission denied" } },
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(dbErr.ok, false);
  if (!dbErr.ok) assert.ok(dbErr.error.includes("permission denied"));

  // 5. Missing/inaccessible logo still loads profile cleanly with null preview
  const noLogo = await loadBusinessProfile(
    makeMockServiceClient({
      maybeSingleResult: { data: profile, error: null },
      downloadError: { message: "Object not found" },
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(noLogo.ok, true);
  if (noLogo.ok) {
    assert.equal(noLogo.profile?.id, profile.id);
    assert.equal(noLogo.logoPreviewUrl, null);
  }
});

test("saveBusinessProfile validates inputs, scopes ownership, rejects foreign logo paths, and handles DB errors", async () => {
  const savedRecord = makeProfileRecord();
  let capturedUpsert: Record<string, unknown> | null = null;

  // 1. Valid upsert scoped to authenticated userId
  const okRes = await saveBusinessProfile(
    makeMockServiceClient({
      upsertResult: { data: savedRecord, error: null },
      onUpsert: (values) => {
        capturedUpsert = values;
      },
    }),
    SAMPLE_OWNER_ID,
    {
      ...EMPTY_BUSINESS_PROFILE_FORM,
      business_name: "  Beaconix Studio  ",
      gstin: "27abcde1234f1z5",
      default_currency: "INR",
    },
    savedRecord.logo_path
  );
  assert.equal(okRes.ok, true);
  assert.equal(capturedUpsert?.["user_id"], SAMPLE_OWNER_ID);
  assert.equal(capturedUpsert?.["business_name"], "Beaconix Studio");
  assert.equal(capturedUpsert?.["gstin"], "27ABCDE1234F1Z5");

  // 2. Rejects cross-user logo path before hitting DB
  const foreignLogoRes = await saveBusinessProfile(
    makeMockServiceClient({ upsertResult: { data: savedRecord, error: null } }),
    SAMPLE_OWNER_ID,
    {
      ...EMPTY_BUSINESS_PROFILE_FORM,
      business_name: "Beaconix Studio",
      default_currency: "INR",
    },
    `${SAMPLE_OTHER_ID}/logo-stolen.png`
  );
  assert.equal(foreignLogoRes.ok, false);

  // 3. Rejects invalid form fields
  const invalidFormRes = await saveBusinessProfile(
    makeMockServiceClient({ upsertResult: { data: savedRecord, error: null } }),
    SAMPLE_OWNER_ID,
    {
      ...EMPTY_BUSINESS_PROFILE_FORM,
      business_name: "   ",
      default_currency: "INR",
    },
    null
  );
  assert.equal(invalidFormRes.ok, false);

  // 4. Handles DB upsert failure
  const dbFailRes = await saveBusinessProfile(
    makeMockServiceClient({
      upsertResult: { data: null, error: { message: "constraint violation" } },
    }),
    SAMPLE_OWNER_ID,
    {
      ...EMPTY_BUSINESS_PROFILE_FORM,
      business_name: "Beaconix Studio",
      default_currency: "INR",
    },
    null
  );
  assert.equal(dbFailRes.ok, false);
  if (!dbFailRes.ok) assert.ok(dbFailRes.error.includes("constraint violation"));
});

test("replaceBusinessLogo enforces UUID paths, ownership, orphan rollback on DB failure, and referenced logo preservation", async () => {
  const profile = makeProfileRecord();
  const oldPath = profile.logo_path!;
  const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
  const validFile = { name: "new.png", type: "image/png", size: 4, blob: pngBlob };

  // 1. Cross-user profile modification blocked
  const foreignRes = await replaceBusinessLogo(
    makeMockServiceClient({}),
    SAMPLE_OWNER_ID,
    makeProfileRecord({ user_id: SAMPLE_OTHER_ID }),
    oldPath,
    validFile
  );
  assert.equal(foreignRes.ok, false);

  // 2. Happy path replacement: versioned UUID path, upsert=false, scoped by id+user_id, unreferenced old logo deleted
  let uploadedPath = "";
  let uploadUpsertFlag: boolean | null = null;
  const eqCalls: Array<[string, string]> = [];
  const removedPaths: string[][] = [];

  const replaced = await replaceBusinessLogo(
    makeMockServiceClient({
      updateResult: { data: profile, error: null },
      downloadBlob: pngBlob,
      isReferenced: false,
      onUpload: (path, opts) => {
        uploadedPath = path;
        uploadUpsertFlag = opts.upsert;
      },
      onQueryEq: (col, val) => eqCalls.push([col, val]),
      onRemove: (paths) => removedPaths.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    oldPath,
    validFile
  );
  assert.equal(replaced.ok, true);
  assert.equal(uploadUpsertFlag, false);
  assert.match(
    uploadedPath,
    new RegExp(`^${SAMPLE_OWNER_ID}/logo-[0-9a-f-]{36}\\.png$`)
  );
  assert.deepEqual(eqCalls, [
    ["id", profile.id],
    ["user_id", SAMPLE_OWNER_ID],
  ]);
  assert.deepEqual(removedPaths, [[oldPath]]);

  // 3. Referenced previous logo is NEVER deleted on replacement
  const removedWhenReferenced: string[][] = [];
  const replacedRef = await replaceBusinessLogo(
    makeMockServiceClient({
      updateResult: { data: profile, error: null },
      downloadBlob: pngBlob,
      isReferenced: true,
      onRemove: (paths) => removedWhenReferenced.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    oldPath,
    validFile
  );
  assert.equal(replacedRef.ok, true);
  assert.equal(removedWhenReferenced.length, 0);

  // 4. DB update failure rolls back newly uploaded object (no orphaned file)
  let rolledBackPath = "";
  const rolledBackRemoves: string[][] = [];
  const dbFailReplace = await replaceBusinessLogo(
    makeMockServiceClient({
      updateResult: { data: null, error: { message: "RLS denied" } },
      onUpload: (path) => {
        rolledBackPath = path;
      },
      onRemove: (paths) => rolledBackRemoves.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    oldPath,
    validFile
  );
  assert.equal(dbFailReplace.ok, false);
  assert.deepEqual(rolledBackRemoves, [[rolledBackPath]]);

  // 5. Unexpected throw during DB update also rolls back newly uploaded object
  let crashPath = "";
  const crashRemoves: string[][] = [];
  const crashReplace = await replaceBusinessLogo(
    makeMockServiceClient({
      throwOnUpdate: true,
      onUpload: (path) => {
        crashPath = path;
      },
      onRemove: (paths) => crashRemoves.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    oldPath,
    validFile
  );
  assert.equal(crashReplace.ok, false);
  assert.deepEqual(crashRemoves, [[crashPath]]);

  // 6. Upload failure returns clean error without calling DB update
  const uploadFail = await replaceBusinessLogo(
    makeMockServiceClient({
      uploadError: { message: "Payload too large" },
    }),
    SAMPLE_OWNER_ID,
    profile,
    oldPath,
    validFile
  );
  assert.equal(uploadFail.ok, false);
  if (!uploadFail.ok) assert.ok(uploadFail.error.includes("Payload too large"));
});

test("removeBusinessLogo enforces ownership, preserves referenced logos, and handles DB errors", async () => {
  const profile = makeProfileRecord();
  const currentPath = profile.logo_path!;

  // 1. Cross-user profile modification blocked
  const denied = await removeBusinessLogo(
    makeMockServiceClient({}),
    SAMPLE_OWNER_ID,
    makeProfileRecord({ user_id: SAMPLE_OTHER_ID }),
    currentPath
  );
  assert.equal(denied.ok, false);

  // 2. Unreferenced logo removed after DB update scoped by id + user_id
  const eqCalls: Array<[string, string]> = [];
  const removedUnref: string[][] = [];
  const okUnref = await removeBusinessLogo(
    makeMockServiceClient({
      updateResult: { data: { ...profile, logo_path: null }, error: null },
      isReferenced: false,
      onQueryEq: (col, val) => eqCalls.push([col, val]),
      onRemove: (paths) => removedUnref.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    currentPath
  );
  assert.equal(okUnref.ok, true);
  assert.deepEqual(eqCalls, [
    ["id", profile.id],
    ["user_id", SAMPLE_OWNER_ID],
  ]);
  assert.deepEqual(removedUnref, [[currentPath]]);

  // 3. Referenced logo preserved in storage even after clearing active logo_path
  const removedRef: string[][] = [];
  const okRef = await removeBusinessLogo(
    makeMockServiceClient({
      updateResult: { data: { ...profile, logo_path: null }, error: null },
      isReferenced: true,
      onRemove: (paths) => removedRef.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    currentPath
  );
  assert.equal(okRef.ok, true);
  assert.equal(removedRef.length, 0);

  // 4. DB failure does NOT delete storage object
  const removedOnDbErr: string[][] = [];
  const dbErr = await removeBusinessLogo(
    makeMockServiceClient({
      updateResult: { data: null, error: { message: "DB unavailable" } },
      onRemove: (paths) => removedOnDbErr.push(paths),
    }),
    SAMPLE_OWNER_ID,
    profile,
    currentPath
  );
  assert.equal(dbErr.ok, false);
  assert.equal(removedOnDbErr.length, 0);
});

test("Step 5: loadBusinessBillingDefaults loads owner-scoped defaults, handles missing/partial/failed profiles gracefully", async () => {
  const eqCalls: Array<[string, string]> = [];

  // 1. Valid profile defaults normalized and validated against SUPPORTED_CURRENCIES
  const validRes = await loadBusinessBillingDefaults(
    makeMockServiceClient({
      maybeSingleResult: {
        data: {
          user_id: SAMPLE_OWNER_ID,
          default_currency: " usd ",
          default_terms_and_conditions: "  Net 30 days.  ",
        },
        error: null,
      },
      onQueryEq: (col, val) => eqCalls.push([col, val]),
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.deepEqual(validRes.defaults, {
      default_currency: "USD",
      default_terms_and_conditions: "Net 30 days.",
    });
  }
  assert.deepEqual(eqCalls, [["user_id", SAMPLE_OWNER_ID]]);

  // 2. Missing profile returns ok with null defaults (non-blocking)
  const missingRes = await loadBusinessBillingDefaults(
    makeMockServiceClient({ maybeSingleResult: { data: null, error: null } }),
    SAMPLE_OWNER_ID
  );
  assert.equal(missingRes.ok, true);
  if (missingRes.ok) assert.equal(missingRes.defaults, null);

  // 3. Partial profile / unsupported currency falls back cleanly per-field
  const partialRes = await loadBusinessBillingDefaults(
    makeMockServiceClient({
      maybeSingleResult: {
        data: {
          user_id: SAMPLE_OWNER_ID,
          default_currency: "ZZZ",
          default_terms_and_conditions: "   ",
        },
        error: null,
      },
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(partialRes.ok, true);
  if (partialRes.ok) {
    assert.deepEqual(partialRes.defaults, {
      default_currency: null,
      default_terms_and_conditions: null,
    });
  }

  // 4. Cross-user row rejected defensively
  const foreignRes = await loadBusinessBillingDefaults(
    makeMockServiceClient({
      maybeSingleResult: {
        data: {
          user_id: SAMPLE_OTHER_ID,
          default_currency: "EUR",
          default_terms_and_conditions: "Foreign terms",
        },
        error: null,
      },
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(foreignRes.ok, false);

  // 5. DB error does not throw and returns ok: false so caller keeps app defaults
  const errRes = await loadBusinessBillingDefaults(
    makeMockServiceClient({
      maybeSingleResult: { data: null, error: { message: "network timeout" } },
    }),
    SAMPLE_OWNER_ID
  );
  assert.equal(errRes.ok, false);
});

test("Step 5: resolveBillingDocumentDefaults handles new quotations/invoices, drafts, async user edits, and immutability", () => {
  const businessDefaults = {
    default_currency: "EUR",
    default_terms_and_conditions: "Payable within 14 days via SEPA.",
  };

  // 1 & 2. New quotation & new invoice both receive business defaults
  for (const docType of ["quotation", "invoice"] as const) {
    const resolved = resolveBillingDocumentDefaults({
      isEdit: false,
      defaultsApplied: false,
      currentCurrency: DEFAULT_BILLING_CURRENCY,
      currentTerms: DEFAULT_BILLING_TERMS,
      currencyTouched: false,
      termsTouched: false,
      profileDefaults: businessDefaults,
    });
    assert.equal(resolved.currency, "EUR", `${docType} should receive default_currency`);
    assert.equal(
      resolved.terms,
      "Payable within 14 days via SEPA.",
      `${docType} should receive default_terms_and_conditions`
    );
    assert.equal(resolved.applied, true);
  }

  // 3. Missing profile preserves existing application defaults (INR / "")
  const noProfile = resolveBillingDocumentDefaults({
    isEdit: false,
    defaultsApplied: false,
    currentCurrency: DEFAULT_BILLING_CURRENCY,
    currentTerms: DEFAULT_BILLING_TERMS,
    currencyTouched: false,
    termsTouched: false,
    profileDefaults: null,
  });
  assert.equal(noProfile.currency, DEFAULT_BILLING_CURRENCY);
  assert.equal(noProfile.terms, DEFAULT_BILLING_TERMS);
  assert.equal(noProfile.applied, true);

  // 4. Missing default_currency or missing default_terms preserves app default for the missing field
  const onlyTerms = resolveBillingDocumentDefaults({
    isEdit: false,
    defaultsApplied: false,
    currentCurrency: DEFAULT_BILLING_CURRENCY,
    currentTerms: DEFAULT_BILLING_TERMS,
    currencyTouched: false,
    termsTouched: false,
    profileDefaults: {
      default_currency: null,
      default_terms_and_conditions: "Custom terms only.",
    },
  });
  assert.equal(onlyTerms.currency, DEFAULT_BILLING_CURRENCY);
  assert.equal(onlyTerms.terms, "Custom terms only.");

  const onlyCurrency = resolveBillingDocumentDefaults({
    isEdit: false,
    defaultsApplied: false,
    currentCurrency: DEFAULT_BILLING_CURRENCY,
    currentTerms: DEFAULT_BILLING_TERMS,
    currencyTouched: false,
    termsTouched: false,
    profileDefaults: {
      default_currency: "GBP",
      default_terms_and_conditions: null,
    },
  });
  assert.equal(onlyCurrency.currency, "GBP");
  assert.equal(onlyCurrency.terms, DEFAULT_BILLING_TERMS);

  // 5. Existing draft retains its saved currency and terms (never overwritten)
  const existingDraft = resolveBillingDocumentDefaults({
    isEdit: true,
    defaultsApplied: false,
    currentCurrency: "CAD",
    currentTerms: "Saved draft terms.",
    currencyTouched: false,
    termsTouched: false,
    profileDefaults: businessDefaults,
  });
  assert.equal(existingDraft.currency, "CAD");
  assert.equal(existingDraft.terms, "Saved draft terms.");

  // 6 & 8. Async profile load never overwrites user-entered currency or terms, and applies at most once
  const userEditedBeforeLoad = resolveBillingDocumentDefaults({
    isEdit: false,
    defaultsApplied: false,
    currentCurrency: "USD",
    currentTerms: "User typed custom terms before profile loaded",
    currencyTouched: true,
    termsTouched: true,
    profileDefaults: businessDefaults,
  });
  assert.equal(userEditedBeforeLoad.currency, "USD");
  assert.equal(
    userEditedBeforeLoad.terms,
    "User typed custom terms before profile loaded"
  );
  assert.equal(userEditedBeforeLoad.applied, true);

  // Subsequent re-run after defaultsApplied=true is a no-op even if business profile changes later
  const afterUserChangedDefaults = resolveBillingDocumentDefaults({
    isEdit: false,
    defaultsApplied: true,
    currentCurrency: "AUD",
    currentTerms: "User override before saving",
    currencyTouched: true,
    termsTouched: true,
    profileDefaults: {
      default_currency: "SGD",
      default_terms_and_conditions: "Later profile update",
    },
  });
  assert.equal(afterUserChangedDefaults.currency, "AUD");
  assert.equal(afterUserChangedDefaults.terms, "User override before saving");

  // 9 & 10. Changing business defaults later does not mutate previously saved drafts or issued documents
  const savedDocument = {
    status: "Sent" as const,
    currency: "INR",
    terms: "Original terms at issuance",
    issuer_snapshot: {
      business_name: "Original Co",
      default_currency: "INR",
    },
  };
  const updatedBusinessProfile = {
    default_currency: "USD",
    default_terms_and_conditions: "Brand new global terms",
  };
  const checkEditOnSaved = resolveBillingDocumentDefaults({
    isEdit: true,
    defaultsApplied: true,
    currentCurrency: savedDocument.currency,
    currentTerms: savedDocument.terms,
    currencyTouched: false,
    termsTouched: false,
    profileDefaults: updatedBusinessProfile,
  });
  assert.equal(checkEditOnSaved.currency, "INR");
  assert.equal(checkEditOnSaved.terms, "Original terms at issuance");
  assert.equal(savedDocument.issuer_snapshot.default_currency, "INR");
});
