import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  AiServiceError,
  generateStructuredJson,
  getAiServerConfig,
} from "@/lib/ai/client";
import { aiRouteRateLimiter } from "@/lib/ai/rate-limit";
import {
  aiQuotationDraftSchema,
  draftQuotationRequestSchema,
} from "@/lib/ai/schemas";

export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are a quotation drafting assistant for Indian service businesses using Beaconix.
Given a job description, draft a realistic, itemized quotation in strict JSON.
NEVER include markdown outside JSON. Return ONLY a JSON object with this exact shape:
{
  "items": [
    {
      "description": "Clear service or material line item",
      "quantity": 1,
      "unit": "hrs | pcs | sqft | visit | lot | ''",
      "unit_price": 0,
      "discount_percent": 0,
      "tax_percent": 18
    }
  ],
  "notes": "Brief scope notes or assumptions for the business owner to review",
  "suggestedValidDays": 14
}
Rules:
- Use positive numeric quantities and non-negative unit_price values (if no rate is mentioned, set unit_price to 0 so the owner fills in their own price).
- Default GST tax_percent to 18 unless the description specifies another rate or tax-exempt work.
- Keep descriptions concise, practical, and easy for a customer to understand.`;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { code: "UNAUTHENTICATED", error: "Please log in to use AI drafting." },
      { status: 401 }
    );
  }

  const rate = aiRouteRateLimiter.check(`draft-quotation:${user.id}`);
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

  const parsedInput = draftQuotationRequestSchema.safeParse(rawBody);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        code: "INVALID_INPUT",
        error:
          parsedInput.error.issues[0]?.message ??
          "Please provide a valid job description.",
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

  const { jobDescription, currency } = parsedInput.data;
  const userPrompt = [
    `Workspace currency: ${currency ?? "INR"}`,
    `Job description:\n${jobDescription}`,
  ].join("\n\n");

  try {
    const draft = await generateStructuredJson({
      config,
      systemPrompt: SYSTEM_PROMPT,
      userPrompt,
      schema: aiQuotationDraftSchema,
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
        error: "Unable to draft quotation right now. Please try again.",
      },
      { status: 502 }
    );
  }
}
