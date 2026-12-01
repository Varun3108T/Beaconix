import {
  BUSINESS_LOGO_BUCKET,
  type BusinessProfileFormValues,
  type BusinessProfileRecord,
} from "./types";
import {
  buildLogoStoragePath,
  isSupportedCurrency,
  validateBusinessProfileInput,
  validateLogoFile,
} from "./validation";
import {
  deleteLogoIfUnreferenced,
  loadBusinessLogoDataUrl,
} from "./logo";

type QueryError = { message?: string } | null;

type BusinessProfilesQueryBuilder = {
  select: (columns: string) => {
    eq: (column: string, value: string) => {
      maybeSingle: () => PromiseLike<{ data: unknown; error: QueryError }>;
    };
  };
  upsert: (
    values: Record<string, unknown>,
    options: { onConflict: string }
  ) => {
    select: (columns: string) => {
      single: () => PromiseLike<{ data: unknown; error: QueryError }>;
    };
  };
  update: (values: Record<string, unknown>) => {
    eq: (column: string, value: string) => {
      eq: (column: string, value: string) => {
        select: (columns: string) => {
          single: () => PromiseLike<{ data: unknown; error: QueryError }>;
        };
      };
    };
  };
};

type StorageUploadBucket = {
  upload: (
    path: string,
    file: Blob | File,
    options: { contentType: string; upsert: boolean }
  ) => Promise<{ data: unknown; error: QueryError }>;
  download: (path: string) => Promise<{ data: Blob | null; error: unknown }>;
  remove: (paths: string[]) => Promise<{ data: unknown; error: unknown }>;
};

export type BusinessProfileServiceClient = {
  from: (table: "business_profiles") => BusinessProfilesQueryBuilder;
  rpc: (
    fn: string,
    args: { p_logo_path: string }
  ) => PromiseLike<{ data: unknown; error: unknown }>;
  storage: {
    from: (bucket: string) => StorageUploadBucket;
  };
};

export type LoadBusinessProfileResult =
  | {
      ok: true;
      profile: BusinessProfileRecord | null;
      logoPreviewUrl: string | null;
    }
  | {
      ok: false;
      error: string;
    };

export type SaveBusinessProfileResult =
  | {
      ok: true;
      profile: BusinessProfileRecord;
    }
  | {
      ok: false;
      error: string;
    };

export type ReplaceBusinessLogoResult =
  | {
      ok: true;
      profile: BusinessProfileRecord | null;
      logoPath: string;
      logoPreviewUrl: string | null;
    }
  | {
      ok: false;
      error: string;
    };

export type RemoveBusinessLogoResult =
  | {
      ok: true;
      profile: BusinessProfileRecord | null;
    }
  | {
      ok: false;
      error: string;
    };

export type LogoUploadFileInput = {
  name: string;
  type: string;
  size: number;
  blob: Blob;
};

/**
 * Loads the authenticated user's own business profile and (if present) its
 * authenticated logo preview data URL. Scoped strictly to `userId`.
 */
export async function loadBusinessProfile(
  supabase: BusinessProfileServiceClient,
  userId: string
): Promise<LoadBusinessProfileResult> {
  if (!userId || !userId.trim()) {
    return { ok: false, error: "Unable to verify your session. Please log in again." };
  }

  try {
    const { data, error } = await supabase
      .from("business_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error: "Failed to load business profile: " + (error.message || "Unknown error"),
      };
    }

    if (!data) {
      return { ok: true, profile: null, logoPreviewUrl: null };
    }

    const record = data as BusinessProfileRecord;
    if (record.user_id && record.user_id !== userId) {
      return {
        ok: false,
        error: "Access denied: business profile does not belong to the signed-in account.",
      };
    }

    let logoPreviewUrl: string | null = null;
    if (record.logo_path) {
      const loaded = await loadBusinessLogoDataUrl(supabase, record.logo_path);
      logoPreviewUrl = loaded?.dataUrl ?? null;
    }

    return { ok: true, profile: record, logoPreviewUrl };
  } catch {
    return { ok: false, error: "Unexpected error loading business settings." };
  }
}

/**
 * Validates and saves (inserts or updates) the authenticated user's business profile.
 * Always derives `user_id` from the authenticated session, never from form data.
 */
export async function saveBusinessProfile(
  supabase: BusinessProfileServiceClient,
  userId: string,
  form: BusinessProfileFormValues,
  logoPath: string | null
): Promise<SaveBusinessProfileResult> {
  if (!userId || !userId.trim()) {
    return { ok: false, error: "Unable to verify your session. Please log in again." };
  }

  const validation = validateBusinessProfileInput(form);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  // Defense-in-depth: ensure any attached logo_path belongs to this user's folder
  if (logoPath && !logoPath.startsWith(`${userId}/`)) {
    return {
      ok: false,
      error: "Invalid logo path for the signed-in account.",
    };
  }

  try {
    const { data, error } = await supabase
      .from("business_profiles")
      .upsert(
        {
          user_id: userId,
          ...validation.payload,
          logo_path: logoPath,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      return {
        ok: false,
        error: error?.message || "Failed to save business profile.",
      };
    }

    return { ok: true, profile: data as BusinessProfileRecord };
  } catch {
    return { ok: false, error: "Unexpected error saving business profile." };
  }
}

/**
 * Uploads a new versioned UUID logo into the private business-logos bucket,
 * updates the existing profile record (strictly scoped by id + user_id), rolls back
 * the new upload if the DB update fails/throws (preventing orphaned files), and
 * deletes the previous logo ONLY if no issued quotation/invoice references it.
 */
export async function replaceBusinessLogo(
  supabase: BusinessProfileServiceClient,
  userId: string,
  profile: BusinessProfileRecord | null,
  previousPath: string | null,
  file: LogoUploadFileInput
): Promise<ReplaceBusinessLogoResult> {
  if (!userId || !userId.trim()) {
    return { ok: false, error: "Unable to verify your session. Please log in again." };
  }

  if (profile && profile.user_id !== userId) {
    return {
      ok: false,
      error: "Access denied: cannot modify another account's business logo.",
    };
  }

  const check = validateLogoFile({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const newPath = buildLogoStoragePath(userId, check.extension);
  let uploaded = false;

  try {
    const { error: uploadErr } = await supabase.storage
      .from(BUSINESS_LOGO_BUCKET)
      .upload(newPath, file.blob, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      return {
        ok: false,
        error: "Logo upload failed: " + (uploadErr.message || "Unknown error"),
      };
    }

    uploaded = true;
    let updatedProfile = profile;

    if (profile) {
      const { data, error: updateErr } = await supabase
        .from("business_profiles")
        .update({ logo_path: newPath })
        .eq("id", profile.id)
        .eq("user_id", userId)
        .select("*")
        .single();

      if (updateErr || !data) {
        await supabase.storage
          .from(BUSINESS_LOGO_BUCKET)
          .remove([newPath])
          .catch(() => {});
        return {
          ok: false,
          error:
            "Logo uploaded but failed to update profile: " +
            (updateErr?.message || "Unknown error"),
        };
      }

      updatedProfile = data as BusinessProfileRecord;
    }

    const preview = await loadBusinessLogoDataUrl(supabase, newPath);

    if (previousPath && previousPath !== newPath) {
      await deleteLogoIfUnreferenced(supabase, previousPath);
    }

    return {
      ok: true,
      profile: updatedProfile,
      logoPath: newPath,
      logoPreviewUrl: preview?.dataUrl ?? null,
    };
  } catch {
    if (uploaded) {
      await supabase.storage
        .from(BUSINESS_LOGO_BUCKET)
        .remove([newPath])
        .catch(() => {});
    }
    return { ok: false, error: "Unexpected error uploading business logo." };
  }
}

export type BusinessBillingDefaults = {
  default_currency: string | null;
  default_terms_and_conditions: string | null;
};

export type LoadBusinessBillingDefaultsResult =
  | {
      ok: true;
      defaults: BusinessBillingDefaults | null;
    }
  | {
      ok: false;
      error: string;
    };

export const DEFAULT_BILLING_CURRENCY = "INR";
export const DEFAULT_BILLING_TERMS = "";

/**
 * Lightweight reader for billing document creation defaults (`default_currency`
 * and `default_terms_and_conditions`). Scoped strictly to `userId` and validates
 * `default_currency` against SUPPORTED_CURRENCIES without downloading logos.
 * Never throws; callers can safely fall back to application defaults on failure.
 */
export async function loadBusinessBillingDefaults(
  supabase: Pick<BusinessProfileServiceClient, "from">,
  userId: string
): Promise<LoadBusinessBillingDefaultsResult> {
  if (!userId || !userId.trim()) {
    return { ok: false, error: "Unable to verify session for business defaults." };
  }

  try {
    const { data, error } = await supabase
      .from("business_profiles")
      .select("user_id, default_currency, default_terms_and_conditions")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error: "Failed to load business defaults: " + (error.message || "Unknown error"),
      };
    }

    if (!data) {
      return { ok: true, defaults: null };
    }

    const row = data as {
      user_id?: string | null;
      default_currency?: string | null;
      default_terms_and_conditions?: string | null;
    };

    if (row.user_id && row.user_id !== userId) {
      return {
        ok: false,
        error: "Access denied: business defaults do not belong to the signed-in account.",
      };
    }

    const normalizedCurrency = (row.default_currency ?? "").trim().toUpperCase();
    const validCurrency = isSupportedCurrency(normalizedCurrency)
      ? normalizedCurrency
      : null;

    const normalizedTerms = (row.default_terms_and_conditions ?? "").trim();

    return {
      ok: true,
      defaults: {
        default_currency: validCurrency,
        default_terms_and_conditions: normalizedTerms || null,
      },
    };
  } catch {
    return { ok: false, error: "Unexpected error loading business defaults." };
  }
}

export type ResolveBillingDefaultsInput = {
  isEdit: boolean;
  defaultsApplied: boolean;
  currentCurrency: string;
  currentTerms: string;
  currencyTouched: boolean;
  termsTouched: boolean;
  profileDefaults: BusinessBillingDefaults | null;
};

export type ResolveBillingDefaultsOutput = {
  currency: string;
  terms: string;
  applied: boolean;
};

/**
 * Pure, deterministic resolver for applying business profile defaults to a
 * quotation or invoice form:
 * - Never modifies existing drafts (`isEdit === true`).
 * - Applies defaults at most once (`defaultsApplied === true` is a no-op).
 * - Never overwrites values the user has already edited (`currencyTouched`, `termsTouched`).
 * - Preserves existing application defaults when profile or individual fields are missing/invalid.
 */
export function resolveBillingDocumentDefaults(
  input: ResolveBillingDefaultsInput
): ResolveBillingDefaultsOutput {
  if (input.isEdit || input.defaultsApplied) {
    return {
      currency: input.currentCurrency,
      terms: input.currentTerms,
      applied: input.defaultsApplied,
    };
  }

  let nextCurrency = input.currentCurrency;
  let nextTerms = input.currentTerms;

  if (input.profileDefaults) {
    const candidateCurrency = (input.profileDefaults.default_currency ?? "")
      .trim()
      .toUpperCase();
    if (!input.currencyTouched && isSupportedCurrency(candidateCurrency)) {
      nextCurrency = candidateCurrency;
    }

    const candidateTerms = (
      input.profileDefaults.default_terms_and_conditions ?? ""
    ).trim();
    if (!input.termsTouched && candidateTerms) {
      nextTerms = candidateTerms;
    }
  }

  return {
    currency: nextCurrency,
    terms: nextTerms,
    applied: true,
  };
}

/**
 * Removes the active logo from the authenticated user's business profile
 * (strictly scoped by id + user_id) and deletes the storage object ONLY if no
 * issued quotation or invoice references it.
 */
export async function removeBusinessLogo(
  supabase: BusinessProfileServiceClient,
  userId: string,
  profile: BusinessProfileRecord | null,
  currentLogoPath: string | null
): Promise<RemoveBusinessLogoResult> {
  if (!userId || !userId.trim()) {
    return { ok: false, error: "Unable to verify your session. Please log in again." };
  }

  if (!currentLogoPath) {
    return { ok: true, profile };
  }

  if (profile && profile.user_id !== userId) {
    return {
      ok: false,
      error: "Access denied: cannot modify another account's business logo.",
    };
  }

  try {
    let updatedProfile = profile;
    if (profile) {
      const { data, error } = await supabase
        .from("business_profiles")
        .update({ logo_path: null })
        .eq("id", profile.id)
        .eq("user_id", userId)
        .select("*")
        .single();

      if (error || !data) {
        return {
          ok: false,
          error: "Failed to remove logo: " + (error?.message || "Unknown error"),
        };
      }
      updatedProfile = data as BusinessProfileRecord;
    }

    await deleteLogoIfUnreferenced(supabase, currentLogoPath);

    return { ok: true, profile: updatedProfile };
  } catch {
    return { ok: false, error: "Unexpected error removing business logo." };
  }
}
