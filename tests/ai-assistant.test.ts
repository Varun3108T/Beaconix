import test from "node:test";
import assert from "node:assert/strict";
import {
  aiCustomerExtractionSchema,
  aiQuotationDraftSchema,
  draftQuotationRequestSchema,
  extractCustomerRequestSchema,
} from "../src/lib/ai/schemas";
import { SlidingWindowRateLimiter } from "../src/lib/ai/rate-limit";
import {
  AiServiceError,
  extractJsonFromText,
  generateStructuredJson,
  getAiServerConfig,
} from "../src/lib/ai/client";

test("AI request schemas validate job descriptions and enquiry text", () => {
  assert.equal(
    draftQuotationRequestSchema.safeParse({ jobDescription: "short" }).success,
    false
  );
  assert.equal(
    draftQuotationRequestSchema.safeParse({
      jobDescription: "Annual switchgear audit for 2 panels and 10 LED tubes",
      currency: "INR",
    }).success,
    true
  );
  assert.equal(
    extractCustomerRequestSchema.safeParse({ enquiryText: "hi" }).success,
    false
  );
  assert.equal(
    extractCustomerRequestSchema.safeParse({
      enquiryText: "Ramesh from Orion Build +91 98201 44510 needs AC service",
    }).success,
    true
  );
});

test("getAiServerConfig enforces server-only API key and supported providers", () => {
  assert.throws(
    () => getAiServerConfig({ AI_PROVIDER: "openai", AI_API_KEY: "" }),
    (err: unknown) =>
      err instanceof AiServiceError && err.code === "AI_NOT_CONFIGURED"
  );

  assert.throws(
    () => getAiServerConfig({ AI_PROVIDER: "unknown", AI_API_KEY: "test-key" }),
    (err: unknown) =>
      err instanceof AiServiceError && err.code === "AI_NOT_CONFIGURED"
  );

  const cfg = getAiServerConfig({
    AI_PROVIDER: "gemini",
    AI_API_KEY: "test-key",
  });
  assert.equal(cfg.provider, "gemini");
  assert.equal(cfg.model, "gemini-2.0-flash");
});

test("extractJsonFromText handles fenced and plain JSON", () => {
  const fenced = '```json\n{"name":"Apex","phone":"+91 98111 22440"}\n```';
  assert.deepEqual(extractJsonFromText(fenced), {
    name: "Apex",
    phone: "+91 98111 22440",
  });
});

test("generateStructuredJson validates provider output with Zod and rejects malformed drafts", async () => {
  const cfg = getAiServerConfig({
    AI_PROVIDER: "openai",
    AI_API_KEY: "test-key",
    AI_MODEL: "gpt-4o-mini",
  });

  const validFetch = (async () =>
    new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                items: [
                  {
                    description: "Panel inspection",
                    quantity: 2,
                    unit: "visit",
                    unit_price: 2500,
                    discount_percent: 0,
                    tax_percent: 18,
                  },
                ],
                notes: "Includes thermal imaging.",
                suggestedValidDays: 14,
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  const draft = await generateStructuredJson({
    config: cfg,
    systemPrompt: "sys",
    userPrompt: "usr",
    schema: aiQuotationDraftSchema,
    fetchFn: validFetch,
  });
  assert.equal(draft.items.length, 1);
  assert.equal(draft.items[0].tax_percent, 18);

  const badFetch = (async () =>
    new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ items: [] }) } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )) as typeof fetch;

  await assert.rejects(
    () =>
      generateStructuredJson({
        config: cfg,
        systemPrompt: "sys",
        userPrompt: "usr",
        schema: aiQuotationDraftSchema,
        fetchFn: badFetch,
      }),
    (err: unknown) =>
      err instanceof AiServiceError && err.code === "AI_INVALID_OUTPUT"
  );

  const customerParsed = aiCustomerExtractionSchema.parse({
    name: "Ramesh Kumar",
    phone: "+91 98201 44510",
    notes: "Needs AC servicing",
  });
  assert.equal(customerParsed.name, "Ramesh Kumar");
  assert.equal(customerParsed.email, "");
});

test("SlidingWindowRateLimiter enforces per-user request quotas", () => {
  const limiter = new SlidingWindowRateLimiter(2, 60_000);
  const t0 = 1_000_000;

  assert.equal(limiter.check("user-a", t0).allowed, true);
  assert.equal(limiter.check("user-a", t0 + 1000).allowed, true);
  const blocked = limiter.check("user-a", t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Separate user is unaffected
  assert.equal(limiter.check("user-b", t0 + 2000).allowed, true);
  // After window expires, user-a is allowed again
  assert.equal(limiter.check("user-a", t0 + 61_000).allowed, true);
});
