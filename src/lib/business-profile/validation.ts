import { SUPPORTED_CURRENCIES } from "../billing/types";
import {
  BUSINESS_LOGO_ALLOWED_MIME_TYPES,
  BUSINESS_LOGO_MAX_BYTES,
  type BusinessProfileFormValues,
  type BusinessProfileRecord,
  type IssuerSnapshot,
} from "./types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function normalizeOptionalText(
  value: string | null | undefined
): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function isSupportedCurrency(
  code: string | null | undefined
): code is (typeof SUPPORTED_CURRENCIES)[number] {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(upper);
}

export function normalizeWebsiteUrl(
  raw: string | null | undefined
): { valid: true; value: string | null } | { valid: false; error: string } {
  const cleaned = normalizeOptionalText(raw);
  if (!cleaned) return { valid: true, value: null };

  // Explicitly reject non-HTTP(S) schemes such as javascript:, data:, file:, ftp:
  const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch && !/^https?$/i.test(schemeMatch[1])) {
    return {
      valid: false,
      error: "Website URL must use http:// or https:// (e.g. https://example.com).",
    };
  }

  const candidate = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname.includes(".")
    ) {
      return {
        valid: false,
        error: "Please enter a valid website URL (e.g. https://example.com).",
      };
    }
    return { valid: true, value: cleaned };
  } catch {
    return {
      valid: false,
      error: "Please enter a valid website URL (e.g. https://example.com).",
    };
  }
}

export type NormalizedBusinessProfilePayload = {
  business_name: string;
  legal_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  gstin: string | null;
  tax_registration_number: string | null;
  default_currency: (typeof SUPPORTED_CURRENCIES)[number];
  payment_instructions: string | null;
  default_terms_and_conditions: string | null;
};

export function validateBusinessProfileInput(
  input: BusinessProfileFormValues
):
  | { valid: true; payload: NormalizedBusinessProfilePayload }
  | { valid: false; error: string } {
  const businessName = input.business_name.trim();
  if (!businessName) {
    return { valid: false, error: "Business name is required." };
  }
  if (businessName.length > 160) {
    return {
      valid: false,
      error: "Business name must be 160 characters or fewer.",
    };
  }

  const email = normalizeOptionalText(input.email);
  if (email && !EMAIL_PATTERN.test(email)) {
    return { valid: false, error: "Please enter a valid business email address." };
  }

  const websiteCheck = normalizeWebsiteUrl(input.website);
  if ("error" in websiteCheck) {
    return { valid: false, error: websiteCheck.error };
  }

  const rawGstin = normalizeOptionalText(input.gstin);
  const gstin = rawGstin ? rawGstin.toUpperCase() : null;
  if (gstin && !GSTIN_PATTERN.test(gstin)) {
    return {
      valid: false,
      error:
        "GSTIN format is invalid (expected 15-character format like 27ABCDE1234F1Z5; format check does not verify government registration), or leave it blank.",
    };
  }

  const rawCurrency = (input.default_currency || "").trim().toUpperCase();
  if (!isSupportedCurrency(rawCurrency)) {
    return {
      valid: false,
      error: `Unsupported currency "${input.default_currency}". Choose one of: ${SUPPORTED_CURRENCIES.join(", ")}.`,
    };
  }

  return {
    valid: true,
    payload: {
      business_name: businessName,
      legal_name: normalizeOptionalText(input.legal_name),
      email,
      phone: normalizeOptionalText(input.phone),
      website: websiteCheck.value,
      address_line_1: normalizeOptionalText(input.address_line_1),
      address_line_2: normalizeOptionalText(input.address_line_2),
      city: normalizeOptionalText(input.city),
      state: normalizeOptionalText(input.state),
      postal_code: normalizeOptionalText(input.postal_code),
      country: normalizeOptionalText(input.country),
      gstin,
      tax_registration_number: normalizeOptionalText(input.tax_registration_number),
      default_currency: rawCurrency,
      payment_instructions: normalizeOptionalText(input.payment_instructions),
      default_terms_and_conditions: normalizeOptionalText(
        input.default_terms_and_conditions
      ),
    },
  };
}

export function validateLogoFile(file: {
  name: string;
  type: string;
  size: number;
}): { valid: true; extension: "png" | "jpg" | "webp" } | { valid: false; error: string } {
  const mime = (file.type || "").toLowerCase().trim();
  if (!(BUSINESS_LOGO_ALLOWED_MIME_TYPES as readonly string[]).includes(mime)) {
    return {
      valid: false,
      error: "Logo must be a PNG, JPEG, or WebP image.",
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: "Selected logo file is empty.",
    };
  }

  if (file.size > BUSINESS_LOGO_MAX_BYTES) {
    return {
      valid: false,
      error: "Logo file must be 2 MB or smaller.",
    };
  }

  const extension =
    mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  return { valid: true, extension };
}

export function buildLogoStoragePath(
  userId: string,
  extension: "png" | "jpg" | "webp",
  uniqueId: string = crypto.randomUUID()
): string {
  return `${userId}/logo-${uniqueId}.${extension}`;
}

export function profileToFormValues(
  profile: BusinessProfileRecord | null | undefined
): BusinessProfileFormValues {
  if (!profile) {
    return {
      business_name: "",
      legal_name: "",
      email: "",
      phone: "",
      website: "",
      address_line_1: "",
      address_line_2: "",
      city: "",
      state: "",
      postal_code: "",
      country: "",
      gstin: "",
      tax_registration_number: "",
      default_currency: "INR",
      payment_instructions: "",
      default_terms_and_conditions: "",
    };
  }

  return {
    business_name: profile.business_name ?? "",
    legal_name: profile.legal_name ?? "",
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    website: profile.website ?? "",
    address_line_1: profile.address_line_1 ?? "",
    address_line_2: profile.address_line_2 ?? "",
    city: profile.city ?? "",
    state: profile.state ?? "",
    postal_code: profile.postal_code ?? "",
    country: profile.country ?? "",
    gstin: profile.gstin ?? "",
    tax_registration_number: profile.tax_registration_number ?? "",
    default_currency: (profile.default_currency || "INR").trim().toUpperCase(),
    payment_instructions: profile.payment_instructions ?? "",
    default_terms_and_conditions: profile.default_terms_and_conditions ?? "",
  };
}

export function profileToIssuerSnapshot(
  profile: BusinessProfileRecord | null | undefined
): IssuerSnapshot | null {
  if (!profile || !profile.business_name?.trim()) return null;
  return {
    business_name: profile.business_name.trim(),
    legal_name: normalizeOptionalText(profile.legal_name),
    email: normalizeOptionalText(profile.email),
    phone: normalizeOptionalText(profile.phone),
    website: normalizeOptionalText(profile.website),
    address_line_1: normalizeOptionalText(profile.address_line_1),
    address_line_2: normalizeOptionalText(profile.address_line_2),
    city: normalizeOptionalText(profile.city),
    state: normalizeOptionalText(profile.state),
    postal_code: normalizeOptionalText(profile.postal_code),
    country: normalizeOptionalText(profile.country),
    gstin: normalizeOptionalText(profile.gstin),
    tax_registration_number: normalizeOptionalText(profile.tax_registration_number),
    payment_instructions: normalizeOptionalText(profile.payment_instructions),
    logo_path: normalizeOptionalText(profile.logo_path),
  };
}

/**
 * Resolves the authoritative issuer details for a billing document or receipt.
 * - Draft documents preview the user's current live business profile (if any).
 * - Issued/historical documents (status !== "Draft") STRICTLY use their frozen
 *   issuer_snapshot and NEVER fall back to the mutable live profile, preserving
 *   legacy document integrity.
 */
export function resolveDocumentIssuer(params: {
  status: string;
  issuerSnapshot?: IssuerSnapshot | null;
  liveProfile?: BusinessProfileRecord | null;
}): IssuerSnapshot | null {
  if (params.status === "Draft") {
    return profileToIssuerSnapshot(params.liveProfile);
  }
  return params.issuerSnapshot ?? null;
}

/**
 * Resolves the authoritative issuer for a payment receipt.
 * Payment receipts STRICTLY use the parent invoice's immutable issuer_snapshot
 * and NEVER read from the mutable live business profile. Legacy invoices with
 * NULL issuer_snapshot return null so legacy BEACONIX branding is preserved.
 */
export function resolveReceiptIssuer(
  parentInvoiceSnapshot?: IssuerSnapshot | null
): IssuerSnapshot | null {
  if (!parentInvoiceSnapshot || !normalizeOptionalText(parentInvoiceSnapshot.business_name)) {
    return null;
  }
  return parentInvoiceSnapshot;
}

/**
 * Formats non-empty address components into clean display lines with no empty labels
 * or stray punctuation.
 */
export function formatIssuerAddressLines(
  issuer: Pick<
    IssuerSnapshot,
    "address_line_1" | "address_line_2" | "city" | "state" | "postal_code" | "country"
  >
): string[] {
  const lines: string[] = [];
  const line1 = normalizeOptionalText(issuer.address_line_1);
  const line2 = normalizeOptionalText(issuer.address_line_2);
  if (line1) lines.push(line1);
  if (line2) lines.push(line2);

  const cityState = [
    normalizeOptionalText(issuer.city),
    normalizeOptionalText(issuer.state),
  ]
    .filter(Boolean)
    .join(", ");
  const postal = normalizeOptionalText(issuer.postal_code);
  const cityStatePostal = [cityState, postal].filter(Boolean).join(" ");
  if (cityStatePostal) lines.push(cityStatePostal);

  const country = normalizeOptionalText(issuer.country);
  if (country) lines.push(country);

  return lines;
}
