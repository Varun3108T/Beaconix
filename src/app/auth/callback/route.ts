import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildSafeAuthRedirectUrl } from "@/lib/auth/redirect";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const redirectUrl = buildSafeAuthRedirectUrl({
        requestUrl: request.url,
        nextParam: next,
        forwardedHost: request.headers.get("x-forwarded-host"),
        isDevelopment: process.env.NODE_ENV === "development",
      });
      return NextResponse.redirect(redirectUrl);
    }
  }

  // Redirect to signup page with error indicator if exchange fails or code is missing
  return NextResponse.redirect(new URL("/signup?error=auth_callback_failed", origin));
}
