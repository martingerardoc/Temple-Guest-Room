import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { AppError } from "../src/lib/errors";
import { createUser, updateUser } from "../src/lib/users";

const db = new PGlite();

let adminId = "";
let staffId = "";

const isStatus = (status: number) => (error: unknown) =>
  error instanceof AppError && error.status === status;

async function updateInTransaction(
  targetId: string,
  currentAdminId: string,
  changes: Record<string, unknown>,
) {
  await db.exec("BEGIN");

  try {
    const result = await updateUser(db, targetId, currentAdminId, changes);
    await db.exec("COMMIT");
    return result;
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}

before(async () => {
  await db.exec(readFileSync("db/migrations/001_init.sql", "utf8"));
  await db.exec(readFileSync("db/migrations/002_user_management.sql", "utf8"));
  await db.exec(readFileSync("db/seed.sql", "utf8"));

  const admin = await createUser(db, {
    name: "Test Administrator",
    email: "admin-test@example.com",
    password: "SecurePassword123!",
    role: "admin",
  });

  adminId = admin.id;

  const staff = await createUser(db, {
    name: "Test Staff",
    email: "staff-test@example.com",
    password: "SecurePassword123!",
    role: "staff",
  });

  staffId = staff.id;
});

test("creates a staff user with an active account", async () => {
  const user = await createUser(db, {
    name: "New Staff",
    email: "new-staff@example.com",
    password: "SecurePassword123!",
    role: "staff",
  });

  assert.equal(user.name, "New Staff");
  assert.equal(user.email, "new-staff@example.com");
  assert.equal(user.role, "staff");
  assert.equal(user.is_active, true);
  assert.ok(user.id);
});

test("rejects a duplicate user email", async () => {
  await assert.rejects(
    createUser(db, {
      name: "Duplicate Staff",
      email: "staff-test@example.com",
      password: "SecurePassword123!",
      role: "staff",
    }),
    isStatus(409),
  );
});

test("updates a user's information", async () => {
  const updated = await updateInTransaction(
    staffId,
    adminId,
    {
      name: "Updated Staff",
      email: "updated-staff@example.com",
    },
  );

  assert.equal(updated.name, "Updated Staff");
  assert.equal(updated.email, "updated-staff@example.com");
});

test("prevents an administrator from deactivating their own account", async () => {
  await assert.rejects(
    updateInTransaction(adminId, adminId, { is_active: false }),
    isStatus(400),
  );
});

test("prevents an administrator from changing their own role", async () => {
  await assert.rejects(
    updateInTransaction(adminId, adminId, { role: "staff" }),
    isStatus(400),
  );
});

test("prevents removing the last active administrator", async () => {
  await assert.rejects(
    updateInTransaction(adminId, staffId, { is_active: false }),
    isStatus(400),
  );
});

test("allows changing another administrator when an active administrator remains", async () => {
  const secondAdmin = await createUser(db, {
    name: "Second Administrator",
    email: "second-admin@example.com",
    password: "SecurePassword123!",
    role: "admin",
  });

  const updated = await updateInTransaction(
    secondAdmin.id,
    adminId,
    { role: "staff" },
  );

  assert.equal(updated.role, "staff");
  assert.equal(updated.is_active, true);
});
