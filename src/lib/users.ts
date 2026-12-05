
import bcrypt from "bcryptjs";
import type { Queryable } from "./db";
import { AppError } from "./errors";
import {
  createUserInput,
  updateUserInput,
} from "./user-validation";

const BCRYPT_ROUNDS = 12;

// Shared lock for serializing administrative account changes.
const ADMIN_USERS_LOCK = 7241938201;

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  is_active: boolean;
  created_at: string;
};

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

export async function listUsers(db: Queryable): Promise<ManagedUser[]> {
  const { rows } = await db.query(
    `SELECT id, name, email, role, is_active, created_at
     FROM users
     ORDER BY created_at DESC, name ASC`,
  );

  return rows;
}

export async function createUser(db: Queryable, raw: unknown) {
  const input = createUserInput.parse(raw);

  const passwordHash = await bcrypt.hash(
    input.password,
    BCRYPT_ROUNDS,
  );

  try {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, is_active, created_at`,
      [input.name, input.email, passwordHash, input.role],
    );

    return rows[0];
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, "A user with this email already exists.");
    }

    throw error;
  }
}

export async function updateUser(
  db: Queryable,
  targetUserId: string,
  currentAdminId: string,
  raw: unknown,
) {
  const input = updateUserInput.parse(raw);

  // This lock is held until the surrounding transaction commits or rolls back.
  // All administrative account changes must use this same lock.
  await db.query(
    "SELECT pg_advisory_xact_lock($1::bigint)",
    [ADMIN_USERS_LOCK],
  );

  const { rows: targetRows } = await db.query(
    `SELECT id, role, is_active
     FROM users
     WHERE id = $1
     FOR UPDATE`,
    [targetUserId],
  );

  const target = targetRows[0];

  if (!target) {
    throw new AppError(404, "User not found.");
  }

  if (
    targetUserId === currentAdminId &&
    input.is_active === false
  ) {
    throw new AppError(400, "You cannot deactivate your own account.");
  }

  if (
    targetUserId === currentAdminId &&
    input.role !== undefined &&
    input.role !== target.role
  ) {
    throw new AppError(400, "You cannot change your own role.");
  }

  const willRemoveAdminPrivileges =
    target.role === "admin" &&
    target.is_active === true &&
    (input.role === "staff" || input.is_active === false);

  if (willRemoveAdminPrivileges) {
    const { rows: adminRows } = await db.query(
      `SELECT COUNT(*)::int AS total
       FROM users
       WHERE role = 'admin'
         AND is_active = true
         AND id <> $1`,
      [targetUserId],
    );

    if (adminRows[0].total < 1) {
      throw new AppError(
        400,
        "At least one active administrator must remain.",
      );
    }
  }

  try {
    const { rows } = await db.query(
      `UPDATE users
       SET name = COALESCE($2, name),
           email = COALESCE($3, email),
           role = COALESCE($4, role),
           is_active = COALESCE($5, is_active)
       WHERE id = $1
       RETURNING id, name, email, role, is_active, created_at`,
      [
        targetUserId,
        input.name ?? null,
        input.email ?? null,
        input.role ?? null,
        input.is_active ?? null,
      ],
    );

    return rows[0];
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, "A user with this email already exists.");
    }

    throw error;
  }
}

