// Run with: npx tsx --test tests/schema.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { verifySchema } from "../src/lib/schema-check";

async function migratedDb() {
  const db = new PGlite();
  const files = readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(readFileSync(`db/migrations/${file}`, "utf8"));
  }
  return db;
}

test("the migrations satisfy every ERD check", async () => {
  const db = await migratedDb();
  await db.exec(readFileSync("db/seed.sql", "utf8"));
  const results = await verifySchema(db);
  const failed = results.filter((r) => !r.ok);
  assert.deepEqual(failed, []);
  assert.ok(results.length >= 20);
});

test("a missing column or table is reported", async () => {
  const db = await migratedDb();
  await db.exec("ALTER TABLE guests DROP COLUMN phone");
  const results = await verifySchema(db);
  const guests = results.find((r) => r.check === "Table guests columns");
  assert.equal(guests?.ok, false);
  assert.match(guests!.detail, /phone/);

  const empty = new PGlite();
  const emptyResults = await verifySchema(empty);
  assert.ok(emptyResults.some((r) => !r.ok && r.detail === "table is missing"));
});

test("a missing index is reported", async () => {
  const db = await migratedDb();
  await db.exec("DROP INDEX reservations_status_idx");
  const results = await verifySchema(db);
  assert.equal(results.find((r) => r.check === "Index reservations_status_idx")?.ok, false);
});