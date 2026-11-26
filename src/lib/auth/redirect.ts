const HOST_PORT_PATTERN = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

/**
 * Validates and normalizes an internal post-authentication redirect path.
 * Rejects protocol-relative URLs (//evil.com), backslashes (/\evil.com),
 * non-path prefixes (.evil.com, @evil.com), control characters, and external origins.
 */
export function sanitizeRedirectPath(rawNext: string | null | undefined): string {
  if (!rawNext) return "/";

  const trimmed = rawNext.trim();
  if (!trimmed) return "/";

  // Reject control characters and backslashes immediately
  if (/[\x00-\x1f\x7f\\]/.test(trimmed)) {
    return "/";
  }

  // Must start with a single forward slash and never "//"
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }

  try {
    const base = "http://beaconix.internal";
    const parsed = new URL(trimmed, base);
    if (parsed.origin !== base || !parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

/**
 * Safely constructs the absolute post-auth redirect URL without trusting
 * unvalidated query strings or malformed x-forwarded-host headers.
 */
export function buildSafeAuthRedirectUrl(params: {
  requestUrl: string;
  nextParam?: string | null;
  forwardedHost?: string | null;
  isDevelopment?: boolean;
}): string {
  const reqUrl = new URL(params.requestUrl);
  const safePath = sanitizeRedirectPath(params.nextParam);

  if (params.isDevelopment) {
    return new URL(safePath, reqUrl.origin).toString();
  }

  const rawForwardedHost = params.forwardedHost?.split(",")[0]?.trim() ?? "";
  if (rawForwardedHost && HOST_PORT_PATTERN.test(rawForwardedHost) && !rawForwardedHost.startsWith(".")) {
    try {
      const candidateOrigin = `https://${rawForwardedHost}`;
      const parsedOrigin = new URL(candidateOrigin);
      if (parsedOrigin.host === rawForwardedHost && !parsedOrigin.username && !parsedOrigin.password) {
        return new URL(safePath, parsedOrigin.origin).toString();
      }
    } catch {
      // Fall back to request URL origin below
    }
  }

  return new URL(safePath, reqUrl.origin).toString();
}

/**
 * Maps auth callback error codes to user-friendly messages for /signup.
 */
export function getAuthCallbackErrorMessage(errorCode: string | null | undefined): string | null {
  if (errorCode === "auth_callback_failed") {
    return "Your confirmation or sign-in link has expired or could not be verified. Please sign up again or log in.";
  }
  return null;
}
