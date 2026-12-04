import { z } from "zod";

// Manufacturer article number: optional, trimmed, empty becomes null. Not unique.
export const skuSchema = z
  .string()
  .trim()
  .max(100)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();
