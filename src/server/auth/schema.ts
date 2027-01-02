import { z } from "zod";
import { safeNext } from "@/lib/safe-next";
import { say } from "@/lib/say";

const EMAIL_MESSAGE = say("Enter a valid email address.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email(EMAIL_MESSAGE).max(254, EMAIL_MESSAGE));

const nextSchema = z.unknown().optional().transform(safeNext);

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, say("Enter your password.")),
  next: nextSchema,
});

export const signUpSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, say("Use at least 8 characters."))
    // bcrypt, used by Supabase Auth, ignores anything after 72 bytes.
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      say("Use a shorter password."),
    ),
  next: nextSchema,
});

export const signOutSchema = z.object({ next: nextSchema });
