import { z } from "zod";

export const ROLES = ["truck_owner", "cargo_owner", "broker"] as const;

export const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  company: z
    .string()
    .trim()
    .max(80)
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  role: z.enum(ROLES),
  language: z.enum(["rw", "sw", "en"]),
  consent: z.literal("on"),
});

export const otpSchema = z.string().regex(/^\d{6}$/);
