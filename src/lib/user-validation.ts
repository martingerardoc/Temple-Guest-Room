
import { z } from "zod";

export const userRole = z.enum(["admin", "staff"]);

export const createUserInput = z
  .object({
    name: z.string().trim().min(2, "Name is required").max(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid email")
      .max(254),
    password: z
      .string()
      .min(12, "Password must contain at least 12 characters")
      .max(128, "Password cannot exceed 128 characters"),
    role: userRole,
  })
  .strict();

export const updateUserInput = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    role: userRole.optional(),
    is_active: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "At least one field must be provided",
  );

export const userId = z.string().uuid("Invalid user id");
