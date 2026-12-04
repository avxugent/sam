import { describe, it, expect } from "vitest";
import { skuSchema } from "@/lib/schemas/model";

describe("skuSchema", () => {
  it("trims", () => expect(skuSchema.parse("  ABC-1 ")).toBe("ABC-1"));
  it("turns empty and whitespace into null", () => {
    expect(skuSchema.parse("")).toBeNull();
    expect(skuSchema.parse("   ")).toBeNull();
  });
  it("keeps null and undefined", () => {
    expect(skuSchema.parse(null)).toBeNull();
    expect(skuSchema.parse(undefined)).toBeUndefined();
  });
  it("accepts 100 chars and rejects 101", () => {
    expect(skuSchema.safeParse("x".repeat(100)).success).toBe(true);
    expect(skuSchema.safeParse("x".repeat(101)).success).toBe(false);
  });
});
