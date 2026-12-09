import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  AiServiceError,
  generateStructuredJson,
  getAiServerConfig,
} from "@/lib/ai/client";
import { aiRouteRateLimiter } from "@/lib/ai/rate-limit";
import {
  aiCustomerExtractionSchema,
  extractCustomerRequestSchema,
} from "@/lib/ai/schemas";

export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You extract customer contact details from raw WhatsApp, SMS, or email enquiry messages for a small service business.
NEVER include markdown outside JSON. Return ONLY a JSON object with this exact shape:
{
  "name": "Customer or company name (empty string if absent)",
  "phone": "Phone number as written or normalized with country code (empty string if absent)",
  "email": "Email address if present, otherwise empty string",
  "address": "Site or business address if present, otherwise empty string",
  "notes": "Short summary of what the customer is asking for",
  "suggestedJobTitle": "Concise 3-7 word job title if work is mentioned, otherwise empty string"
}
Rules:
- Never invent phone numbers, emails, or addresses that are not in the message.
- Keep all strings plain text and concise.`;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", error: "Please log in to use AI extraction." },
      { status: 401 }
    );
  }

  const rate = aiRouteRateLimiter.check(`extract-customer:${user.id}`);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        code: "RATE_LIMITED",
        error: `Too many AI requests. Please wait ${rate.retryAfterSeconds}s and try again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedInput = extractCustomerRequestSchema.safeParse(rawBody);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        code: "INVALID_INPUT",
        error:
          parsedInput.error.issues[0]?.message ??
          "Please paste a valid enquiry message.",
      },
      { status: 400 }
    );
  }

  let config;
  try {
    config = getAiServerConfig();
  } catch (err) {
    const status = err instanceof AiServiceError ? err.status : 503;
    const message =
      err instanceof AiServiceError
        ? err.message
        : "AI assistance is not configured on this server.";
    return NextResponse.json(
      { code: "AI_NOT_CONFIGURED", error: message },
      { status }
    );
  }

  try {
    const draft = await generateStructuredJson({
      config,
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: `Enquiry message:\n${parsedInput.data.enquiryText}`,
      schema: aiCustomerExtractionSchema,
    });

    return NextResponse.json(
      { ok: true, draft },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json(
        { code: err.code, error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        code: "AI_PROVIDER_ERROR",
        error: "Unable to extract details right now. Please try again.",
      },
      { status: 502 }
    );
  }
}
