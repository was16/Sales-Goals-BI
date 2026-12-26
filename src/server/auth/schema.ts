import { z } from "zod";
import { safeNext } from "@/lib/safe-next";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254, "Enter a valid email address."));

const nextSchema = z.unknown().optional().transform(safeNext);

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
  next: nextSchema,
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    // bcrypt, used by Supabase Auth, ignores anything after 72 bytes.
    .refine((value) => new TextEncoder().encode(value).length <= 72, "Use a shorter password."),
  next: nextSchema,
});

export const signOutSchema = z.object({ next: nextSchema });
