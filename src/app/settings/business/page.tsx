"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import { SUPPORTED_CURRENCIES } from "@/lib/billing/types";
import {
  BUSINESS_LOGO_BUCKET,
  EMPTY_BUSINESS_PROFILE_FORM,
  type BusinessProfileFormValues,
  type BusinessProfileRecord,
} from "@/lib/business-profile/types";
import {
  buildLogoStoragePath,
  profileToFormValues,
  validateBusinessProfileInput,
  validateLogoFile,
} from "@/lib/business-profile/validation";
import {
  deleteLogoIfUnreferenced,
  loadBusinessLogoDataUrl,
} from "@/lib/business-profile/logo";

export default function BusinessSettingsPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<BusinessProfileRecord | null>(null);
  const [form, setForm] = useState<BusinessProfileFormValues>(
    EMPTY_BUSINESS_PROFILE_FORM
  );
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isRemovingLogo, setIsRemovingLogo] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
          error: authErr,
        } = await supabase.auth.getUser();

        if (!active) return;
        if (authErr || !user) {
          setLoadError("Unable to verify your session. Please log in again.");
          setIsLoading(false);
          return;
        }

        setUserId(user.id);

        const { data, error } = await supabase
          .from("business_profiles")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle();

        if (!active) return;

        if (error) {
          setLoadError("Failed to load business profile: " + error.message);
        } else if (data) {
          const record = data as BusinessProfileRecord;
          setProfile(record);
          setForm(profileToFormValues(record));
          setLogoPath(record.logo_path);

          if (record.logo_path) {
            const loadedLogo = await loadBusinessLogoDataUrl(
              supabase,
              record.logo_path
            );
            if (active && loadedLogo) {
              setLogoPreviewUrl(loadedLogo.dataUrl);
            }
          }
        }
      } catch {
        if (active) {
          setLoadError("Unexpected error loading business settings.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const updateField = (
    field: keyof BusinessProfileFormValues,
    value: string
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSuccessMessage(null);
  };

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || !userId) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const validation = validateBusinessProfileInput(form);
    if (!validation.valid) {
      setErrorMessage(validation.error);
      return;
    }

    setIsSaving(true);
    try {
      const supabase = createClient();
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

      if (error) {
        setErrorMessage(error.message || "Failed to save business profile.");
      } else if (data) {
        const saved = data as BusinessProfileRecord;
        setProfile(saved);
        setForm(profileToFormValues(saved));
        setLogoPath(saved.logo_path);
        setSuccessMessage(
          "Business profile saved. New documents will use these settings while previously issued documents keep their historical snapshot."
        );
      }
    } catch {
      setErrorMessage("Unexpected error saving business profile.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    // Reset input value so re-selecting the same filename triggers onChange
    event.target.value = "";
    if (!file || !userId || isUploadingLogo) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const check = validateLogoFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.valid) {
      setErrorMessage(check.error);
      return;
    }

    setIsUploadingLogo(true);
    const previousPath = logoPath;
    const newPath = buildLogoStoragePath(userId, check.extension);

    try {
      const supabase = createClient();
      const { error: uploadErr } = await supabase.storage
        .from(BUSINESS_LOGO_BUCKET)
        .upload(newPath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadErr) {
        setErrorMessage("Logo upload failed: " + uploadErr.message);
        return;
      }

      // If profile already exists in DB, persist logo_path immediately
      if (profile) {
        const { data, error: updateErr } = await supabase
          .from("business_profiles")
          .update({ logo_path: newPath })
          .eq("id", profile.id)
          .select("*")
          .single();

        if (updateErr) {
          await supabase.storage.from(BUSINESS_LOGO_BUCKET).remove([newPath]);
          setErrorMessage(
            "Logo uploaded but failed to update profile: " + updateErr.message
          );
          return;
        }

        setProfile(data as BusinessProfileRecord);
      }

      setLogoPath(newPath);
      const preview = await loadBusinessLogoDataUrl(supabase, newPath);
      setLogoPreviewUrl(preview?.dataUrl ?? null);

      if (previousPath && previousPath !== newPath) {
        await deleteLogoIfUnreferenced(supabase, previousPath);
      }

      setSuccessMessage(
        profile
          ? "Business logo updated successfully."
          : "Logo uploaded. Click Save Business Profile below to finish creating your profile."
      );
    } catch {
      setErrorMessage("Unexpected error uploading business logo.");
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!logoPath || isRemovingLogo) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsRemovingLogo(true);

    const pathToClean = logoPath;
    try {
      const supabase = createClient();
      if (profile) {
        const { data, error } = await supabase
          .from("business_profiles")
          .update({ logo_path: null })
          .eq("id", profile.id)
          .select("*")
          .single();

        if (error) {
          setErrorMessage("Failed to remove logo: " + error.message);
          return;
        }
        setProfile(data as BusinessProfileRecord);
      }

      setLogoPath(null);
      setLogoPreviewUrl(null);
      await deleteLogoIfUnreferenced(supabase, pathToClean);
      setSuccessMessage(
        "Business logo removed. Previously issued documents retain their historical logo snapshot."
      );
    } catch {
      setErrorMessage("Unexpected error removing business logo.");
    } finally {
      setIsRemovingLogo(false);
    }
  };

  const inputClassName =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-[#52525b] dark:bg-[#27272a] dark:text-white dark:focus:ring-blue-900/40";
  const labelClassName =
    "mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#09090b] dark:text-[#f4f4f5]">
      <AppHeader />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-8">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
            Account &amp; Billing Identity
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Business Profile &amp; Tax Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure your company identity, logo, GSTIN, default currency, and
            payment instructions for newly issued quotations, invoices, and
            receipts.
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-8 dark:border-[#303036] dark:bg-[#18181b]">
            <div className="h-6 w-48 animate-pulse rounded bg-slate-200 dark:bg-[#27272a]" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-10 animate-pulse rounded bg-slate-100 dark:bg-[#27272a]" />
              <div className="h-10 animate-pulse rounded bg-slate-100 dark:bg-[#27272a]" />
            </div>
            <div className="h-24 animate-pulse rounded bg-slate-100 dark:bg-[#27272a]" />
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {loadError}
          </div>
        ) : (
          <div className="space-y-6">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
              >
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div
                role="status"
                className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
              >
                {successMessage}
              </div>
            )}

            {/* Business Logo Card */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Business Logo
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Displayed on quotation, invoice, and payment receipt PDFs.
                Accepted formats: PNG, JPEG, or WebP (max 2 MB). Stored
                privately for your account only.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-5">
                <div className="flex h-20 w-40 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2 dark:border-[#52525b] dark:bg-[#111113]">
                  {logoPreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoPreviewUrl}
                      alt="Business logo preview"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      No logo uploaded
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    id="business-logo-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingLogo || isRemovingLogo}
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {isUploadingLogo
                      ? "Uploading..."
                      : logoPath
                      ? "Replace Logo"
                      : "Upload Logo"}
                  </button>

                  {logoPath && (
                    <button
                      type="button"
                      disabled={isRemovingLogo || isUploadingLogo}
                      onClick={handleRemoveLogo}
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-60 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                    >
                      {isRemovingLogo ? "Removing..." : "Remove Logo"}
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Profile Form */}
            <form onSubmit={handleSaveProfile} className="space-y-6">
              {/* Business Identity */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
                <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
                  Business Details
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bp-business-name" className={labelClassName}>
                      Business Name *
                    </label>
                    <input
                      id="bp-business-name"
                      type="text"
                      required
                      maxLength={160}
                      placeholder="e.g. Apex Electrical Services"
                      value={form.business_name}
                      disabled={isSaving}
                      onChange={(e) => updateField("business_name", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-legal-name" className={labelClassName}>
                      Legal Name
                    </label>
                    <input
                      id="bp-legal-name"
                      type="text"
                      maxLength={160}
                      placeholder="e.g. Apex Electrical Solutions Pvt. Ltd."
                      value={form.legal_name}
                      disabled={isSaving}
                      onChange={(e) => updateField("legal_name", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-email" className={labelClassName}>
                      Business Email
                    </label>
                    <input
                      id="bp-email"
                      type="email"
                      placeholder="billing@yourbusiness.com"
                      value={form.email}
                      disabled={isSaving}
                      onChange={(e) => updateField("email", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-phone" className={labelClassName}>
                      Business Phone
                    </label>
                    <input
                      id="bp-phone"
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={form.phone}
                      disabled={isSaving}
                      onChange={(e) => updateField("phone", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="bp-website" className={labelClassName}>
                      Website
                    </label>
                    <input
                      id="bp-website"
                      type="text"
                      placeholder="https://yourbusiness.com"
                      value={form.website}
                      disabled={isSaving}
                      onChange={(e) => updateField("website", e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                </div>
              </section>

              {/* Address */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
                <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
                  Business Address
                </h2>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="bp-address-1" className={labelClassName}>
                      Address Line 1
                    </label>
                    <input
                      id="bp-address-1"
                      type="text"
                      placeholder="Street address, building, suite"
                      value={form.address_line_1}
                      disabled={isSaving}
                      onChange={(e) => updateField("address_line_1", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="bp-address-2" className={labelClassName}>
                      Address Line 2
                    </label>
                    <input
                      id="bp-address-2"
                      type="text"
                      placeholder="Area, landmark (optional)"
                      value={form.address_line_2}
                      disabled={isSaving}
                      onChange={(e) => updateField("address_line_2", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-city" className={labelClassName}>
                      City
                    </label>
                    <input
                      id="bp-city"
                      type="text"
                      placeholder="Gurugram"
                      value={form.city}
                      disabled={isSaving}
                      onChange={(e) => updateField("city", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-state" className={labelClassName}>
                      State / Province
                    </label>
                    <input
                      id="bp-state"
                      type="text"
                      placeholder="Haryana"
                      value={form.state}
                      disabled={isSaving}
                      onChange={(e) => updateField("state", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-postal" className={labelClassName}>
                      Postal Code
                    </label>
                    <input
                      id="bp-postal"
                      type="text"
                      placeholder="122001"
                      value={form.postal_code}
                      disabled={isSaving}
                      onChange={(e) => updateField("postal_code", e.target.value)}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-country" className={labelClassName}>
                      Country
                    </label>
                    <input
                      id="bp-country"
                      type="text"
                      placeholder="India"
                      value={form.country}
                      disabled={isSaving}
                      onChange={(e) => updateField("country", e.target.value)}
                      className={inputClassName}
                    />
                  </div>
                </div>
              </section>

              {/* Tax & Default Currency */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
                <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
                  Tax &amp; Currency Settings
                </h2>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="bp-gstin" className={labelClassName}>
                      GSTIN (Optional)
                    </label>
                    <input
                      id="bp-gstin"
                      type="text"
                      maxLength={15}
                      placeholder="27ABCDE1234F1Z5"
                      value={form.gstin}
                      disabled={isSaving}
                      onChange={(e) =>
                        updateField("gstin", e.target.value.toUpperCase())
                      }
                      className={`${inputClassName} font-mono uppercase`}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-tax-reg" className={labelClassName}>
                      Tax Registration #
                    </label>
                    <input
                      id="bp-tax-reg"
                      type="text"
                      placeholder="PAN / VAT / EIN (optional)"
                      value={form.tax_registration_number}
                      disabled={isSaving}
                      onChange={(e) =>
                        updateField("tax_registration_number", e.target.value)
                      }
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label htmlFor="bp-currency" className={labelClassName}>
                      Default Currency *
                    </label>
                    <select
                      id="bp-currency"
                      value={form.default_currency}
                      disabled={isSaving}
                      onChange={(e) =>
                        updateField("default_currency", e.target.value)
                      }
                      className={inputClassName}
                    >
                      {SUPPORTED_CURRENCIES.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Default currency applies to newly created quotations and
                  invoices. Existing documents always retain their original
                  currency and amounts.
                </p>
              </section>

              {/* Payment Instructions & Default Terms */}
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-[#303036] dark:bg-[#18181b]">
                <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
                  Payment Instructions &amp; Default Terms
                </h2>

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="bp-payment-instructions"
                      className={labelClassName}
                    >
                      Payment Instructions
                    </label>
                    <textarea
                      id="bp-payment-instructions"
                      rows={3}
                      placeholder="Bank Name, Account Number, IFSC, UPI ID, or wire transfer instructions shown on invoice PDFs..."
                      value={form.payment_instructions}
                      disabled={isSaving}
                      onChange={(e) =>
                        updateField("payment_instructions", e.target.value)
                      }
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bp-default-terms"
                      className={labelClassName}
                    >
                      Default Terms &amp; Conditions
                    </label>
                    <textarea
                      id="bp-default-terms"
                      rows={4}
                      placeholder="Standard payment terms, warranty clauses, or quotation validity notes pre-filled on new documents..."
                      value={form.default_terms_and_conditions}
                      disabled={isSaving}
                      onChange={(e) =>
                        updateField(
                          "default_terms_and_conditions",
                          e.target.value
                        )
                      }
                      className={inputClassName}
                    />
                  </div>
                </div>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Issued quotations and invoices freeze your business details at
                  the moment they are marked Sent.
                </p>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {isSaving ? "Saving..." : "Save Business Profile"}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
