export const BUSINESS_LOGO_BUCKET = "business-logos";
export const BUSINESS_LOGO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const BUSINESS_LOGO_ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type BusinessLogoMimeType =
  (typeof BUSINESS_LOGO_ALLOWED_MIME_TYPES)[number];

export type IssuerSnapshot = {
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
  payment_instructions: string | null;
  logo_path: string | null;
  captured_at?: string | null;
};

export type BusinessProfileRecord = {
  id: string;
  user_id: string;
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
  default_currency: string;
  payment_instructions: string | null;
  default_terms_and_conditions: string | null;
  logo_path: string | null;
  created_at: string;
  updated_at: string;
};

export type BusinessProfileFormValues = {
  business_name: string;
  legal_name: string;
  email: string;
  phone: string;
  website: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  gstin: string;
  tax_registration_number: string;
  default_currency: string;
  payment_instructions: string;
  default_terms_and_conditions: string;
};

export type PdfLogoImage = {
  dataUrl: string;
  format: "PNG" | "JPEG";
};

export const EMPTY_BUSINESS_PROFILE_FORM: BusinessProfileFormValues = {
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
