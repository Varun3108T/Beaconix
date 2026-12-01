import {
  BUSINESS_LOGO_ALLOWED_MIME_TYPES,
  BUSINESS_LOGO_BUCKET,
  BUSINESS_LOGO_MAX_BYTES,
  type PdfLogoImage,
} from "./types";

type StorageDownloadBucket = {
  download: (path: string) => Promise<{ data: Blob | null; error: unknown }>;
};

type StorageRemoveBucket = {
  remove: (paths: string[]) => Promise<{ data: unknown; error: unknown }>;
};

export type LogoDownloadClient = {
  storage: {
    from: (bucket: string) => StorageDownloadBucket;
  };
};

export type LogoCleanupClient = {
  rpc: (
    fn: string,
    args: { p_logo_path: string }
  ) => PromiseLike<{ data: unknown; error: unknown }>;
  storage: {
    from: (bucket: string) => StorageRemoveBucket;
  };
};

async function blobToDataUrl(blob: Blob, mime: string): Promise<string> {
  if (typeof FileReader !== "undefined") {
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

  // Fallback for Node.js / non-DOM test environments
  const bytes = Buffer.from(await blob.arrayBuffer());
  return `data:${mime};base64,${bytes.toString("base64")}`;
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
 * Never exposes public/signed Storage URLs. Handles missing, inaccessible,
 * deleted, empty, oversized, and unsupported logo files gracefully by returning null.
 */
export async function loadBusinessLogoDataUrl(
  supabase: LogoDownloadClient,
  logoPath: string | null | undefined
): Promise<PdfLogoImage | null> {
  if (!logoPath || !logoPath.trim()) return null;

  try {
    const { data: blob, error } = await supabase.storage
      .from(BUSINESS_LOGO_BUCKET)
      .download(logoPath.trim());

    if (error || !blob) return null;

    if (!Number.isFinite(blob.size) || blob.size <= 0 || blob.size > BUSINESS_LOGO_MAX_BYTES) {
      return null;
    }

    const mime = (blob.type || "").toLowerCase().trim();
    if (!(BUSINESS_LOGO_ALLOWED_MIME_TYPES as readonly string[]).includes(mime)) {
      return null;
    }

    const rawDataUrl = await blobToDataUrl(blob, mime);

    if (mime === "image/jpeg") {
      return { dataUrl: rawDataUrl, format: "JPEG" };
    }
    if (mime === "image/png") {
      return { dataUrl: rawDataUrl, format: "PNG" };
    }

    // Convert WebP to PNG in browser environments for universal jsPDF compatibility
    if (typeof document !== "undefined" && typeof Image !== "undefined") {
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
 * or invoice issuer_snapshot references it. Fails safely (preserves the file) on error.
 */
export async function deleteLogoIfUnreferenced(
  supabase: LogoCleanupClient,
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
