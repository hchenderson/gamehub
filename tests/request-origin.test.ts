import { describe, expect, it } from "vitest";
import { isAllowedRequestOrigin } from "@/lib/request-origin";

describe("request origin validation", () => {
  it("accepts the public App Hosting forwarded host", () => {
    expect(isAllowedRequestOrigin(
      "https://gamehub.example.com",
      ["gamehub.example.com", "internal:8080"],
      true,
    )).toBe(true);
  });

  it("rejects an unrelated or malformed origin", () => {
    expect(isAllowedRequestOrigin("https://attacker.example", ["gamehub.example.com"], true)).toBe(false);
    expect(isAllowedRequestOrigin("not a URL", ["gamehub.example.com"], true)).toBe(false);
  });

  it("requires an origin in production", () => {
    expect(isAllowedRequestOrigin(null, ["gamehub.example.com"], true)).toBe(false);
    expect(isAllowedRequestOrigin(null, ["localhost:3000"], false)).toBe(true);
  });
});
