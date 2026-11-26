import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSafeAuthRedirectUrl,
  getAuthCallbackErrorMessage,
  sanitizeRedirectPath,
} from "../src/lib/auth/redirect";

test("sanitizeRedirectPath allows valid internal paths with query and hash", () => {
  assert.equal(sanitizeRedirectPath(null), "/");
  assert.equal(sanitizeRedirectPath(undefined), "/");
  assert.equal(sanitizeRedirectPath(""), "/");
  assert.equal(sanitizeRedirectPath("   "), "/");
  assert.equal(sanitizeRedirectPath("/"), "/");
  assert.equal(sanitizeRedirectPath("/quotations"), "/quotations");
  assert.equal(
    sanitizeRedirectPath("/invoices/123?tab=payments#receipt"),
    "/invoices/123?tab=payments#receipt"
  );
});

test("sanitizeRedirectPath blocks open-redirect payloads", () => {
  const attacks = [
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "\\evil.example",
    "https://evil.example/phish",
    "http://evil.example",
    ".evil.example",
    "@evil.example",
    "javascript:alert(1)",
    "/\r\nLocation: https://evil.example",
  ];

  for (const payload of attacks) {
    assert.equal(
      sanitizeRedirectPath(payload),
      "/",
      `Expected payload "${payload}" to be neutralized to "/"`
    );
  }
});

test("buildSafeAuthRedirectUrl prevents host concatenation and poisoned x-forwarded-host", () => {
  assert.equal(
    buildSafeAuthRedirectUrl({
      requestUrl: "https://beaconix.vercel.app/auth/callback?code=abc&next=.attacker.example",
      nextParam: ".attacker.example",
      isDevelopment: false,
    }),
    "https://beaconix.vercel.app/"
  );

  assert.equal(
    buildSafeAuthRedirectUrl({
      requestUrl: "https://beaconix.vercel.app/auth/callback?code=abc&next=@attacker.example",
      nextParam: "@attacker.example",
      forwardedHost: "evil.example@beaconix.vercel.app",
      isDevelopment: false,
    }),
    "https://beaconix.vercel.app/"
  );

  assert.equal(
    buildSafeAuthRedirectUrl({
      requestUrl: "http://internal:3000/auth/callback?code=abc",
      nextParam: "/reports?preset=this_month",
      forwardedHost: "beaconix.vercel.app, proxy.internal",
      isDevelopment: false,
    }),
    "https://beaconix.vercel.app/reports?preset=this_month"
  );

  assert.equal(
    buildSafeAuthRedirectUrl({
      requestUrl: "http://localhost:3000/auth/callback?code=abc",
      nextParam: "//evil.example",
      forwardedHost: "evil.example",
      isDevelopment: true,
    }),
    "http://localhost:3000/"
  );
});

test("getAuthCallbackErrorMessage maps callback failure query parameter", () => {
  assert.equal(getAuthCallbackErrorMessage(null), null);
  assert.equal(getAuthCallbackErrorMessage("unknown"), null);
  assert.match(
    getAuthCallbackErrorMessage("auth_callback_failed") ?? "",
    /expired|verified/i
  );
});
