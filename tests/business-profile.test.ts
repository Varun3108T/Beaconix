import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLogoStoragePath,
  formatIssuerAddressLines,
  isSupportedCurrency,
  resolveDocumentIssuer,
  validateBusinessProfileInput,
  validateLogoFile,
} from "../src/lib/business-profile/validation";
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
