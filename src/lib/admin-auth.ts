import { timingSafeEqual } from "node:crypto";
import { AppError } from "./errors";

/**
 * TEMPORARY staff protection until Auth.js login is built.
 * Staff requests must send the header  x-admin-key: <ADMIN_API_KEY from .env>.
 * Replace this with a real session check when Auth.js is added.
 */
export function requireAdmin(request: Request): void {
  const expected = process.env.ADMIN_API_KEY ?? "";
  const given = request.headers.get("x-admin-key") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AppError(401, "Staff authentication is required.");
  }
}