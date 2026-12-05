
import { auth } from "@/auth";
import { pool } from "@/lib/db";
import { AppError } from "./errors";

export type AdminSessionUser = {
  id: string;
  role: "admin" | "staff";
};

/**
 * Requires an authenticated and active admin or staff account.
 * The current role is always verified against the database.
 */
export async function requireAdmin(): Promise<AdminSessionUser> {
  const session = await auth();

  if (!session?.user?.id) {
    throw new AppError(401, "Staff authentication is required.");
  }

  const result = await pool.query<{
    id: string;
    role: "admin" | "staff";
  }>(
    `SELECT id, role
     FROM users
     WHERE id = $1
       AND is_active = true
     LIMIT 1`,
    [session.user.id],
  );

  const user = result.rows[0];

  if (!user) {
    throw new AppError(401, "Your account is inactive or no longer exists.");
  }

  if (user.role !== "admin" && user.role !== "staff") {
    throw new AppError(403, "You do not have permission to access this resource.");
  }

  return {
    id: user.id,
    role: user.role,
  };
}

/**
 * Requires an active administrator account.
 * Used for internal user account management.
 */
export async function requireAdministrator(): Promise<AdminSessionUser> {
  const user = await requireAdmin();

  if (user.role !== "admin") {
    throw new AppError(403, "Only administrators can manage user accounts.");
  }

  return user;
}
