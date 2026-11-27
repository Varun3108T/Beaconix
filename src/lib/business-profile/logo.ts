import type { SupabaseClient } from "@supabase/supabase-js";
import { BUSINESS_LOGO_BUCKET, type PdfLogoImage } from "./types";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to convert logo blob to data URL."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error."));
    reader.readAsDataURL(blob);
  });
}

function convertImageDataUrlToPng(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width || 200;
      canvas.height = img.naturalHeight || img.height || 200;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context unavailable."));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => reject(new Error("Failed to decode logo image."));
    img.src = dataUrl;
  });
}

/**
 * Downloads an authenticated user's private business logo from Supabase Storage
 * and converts it into a jsPDF-compatible PNG or JPEG data URL.
 * Returns null gracefully if the logo is missing or cannot be loaded.
 */
export async function loadBusinessLogoDataUrl(
  supabase: SupabaseClient,
  logoPath: string | null | undefined
): Promise<PdfLogoImage | null> {
  if (!logoPath || !logoPath.trim()) return null;

  try {
    const { data: blob, error } = await supabase.storage
      .from(BUSINESS_LOGO_BUCKET)
      .download(logoPath.trim());

    if (error || !blob) return null;

    const rawDataUrl = await blobToDataUrl(blob);
    const mime = (blob.type || "").toLowerCase();

    if (mime === "image/jpeg" || mime === "image/jpg") {
      return { dataUrl: rawDataUrl, format: "JPEG" };
    }
    if (mime === "image/png") {
      return { dataUrl: rawDataUrl, format: "PNG" };
    }

    // Convert WebP (or any other browser-decodable raster) to PNG for universal jsPDF compatibility
    if (typeof document !== "undefined") {
      const pngDataUrl = await convertImageDataUrlToPng(rawDataUrl);
      return { dataUrl: pngDataUrl, format: "PNG" };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Deletes an old logo object from Supabase Storage ONLY if no issued quotation
 * or invoice issuer_snapshot references it.
 */
export async function deleteLogoIfUnreferenced(
  supabase: SupabaseClient,
  logoPath: string | null | undefined
): Promise<void> {
  if (!logoPath || !logoPath.trim()) return;
  try {
    const { data: isReferenced, error } = await supabase.rpc(
      "is_logo_referenced_by_issued_docs",
      { p_logo_path: logoPath.trim() }
    );
    if (error || isReferenced) return;
    await supabase.storage.from(BUSINESS_LOGO_BUCKET).remove([logoPath.trim()]);
  } catch {
    // Non-fatal cleanup; never block profile save
  }
}
