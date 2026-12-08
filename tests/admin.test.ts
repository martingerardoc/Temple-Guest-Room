// Run with: npx tsx --test tests/admin.test.ts
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { ZodError } from "zod";
import { createReservation, lookupReservation, updateReservationByGuest } from "../src/lib/reservations";
import { changeReservationStatus, getReservationForAdmin, listReservationsForAdmin } from "../src/lib/admin";
import { getAvailability } from "../src/lib/availability";
import { AppError } from "../src/lib/errors";
import { todayInTemple } from "../src/lib/dates";

const db = new PGlite();
let menId = "";

function plusDays(days: number): string {
  return new Date(Date.parse(todayInTemple()) + days * 86_400_000).toISOString().slice(0, 10);
}

const request = (over: Record<string, unknown> = {}) => ({
  full_name: "Test Guest",
  email: "guest@example.com",
  phone: "+54 11 5555 1234",
  category_id: menId,
  arrival_date: plusDays(40),
  departure_date: plusDays(43),
  male_count: 2,
  female_count: 0,
  ...over,
});

async function idOf(referenceCode: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM reservations WHERE reference_code = $1",
    [referenceCode],
  );

  const reservation = rows[0];

  if (!reservation) {
    throw new Error(`Reservation not found: ${referenceCode}`);
  }

  return reservation.id;
}

const isStatus = (status: number) => (e: unknown) => e instanceof AppError && e.status === status;

before(async () => {
  await db.exec(readFileSync("db/migrations/001_init.sql", "utf8"));
await db.exec(readFileSync("db/migrations/002_user_management.sql", "utf8"));
await db.exec(readFileSync("db/seed.sql", "utf8"));

  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM room_categories WHERE gender_restriction = 'male'",
  );

  const menCategory = rows[0];

  if (!menCategory) {
    throw new Error("Men's room category was not found in the test database.");
  }

  menId = menCategory.id;
});

test("approve records the decision and uses up rooms", async () => {
  const { reference_code } = await createReservation(db, request({ email: "a1@example.com" }));
  const id = await idOf(reference_code);
  const updated = await changeReservationStatus(db, id, { action: "approve" });
  assert.equal(updated.status, "approved");
  assert.ok(updated.decided_at);
  const [cat] = await getAvailability(db, { arrival: plusDays(40), departure: plusDays(41), categoryId: menId });
  assert.equal(cat.rooms_left, cat.total_rooms - 1);
});

test("approval is blocked with 409 when capacity would be exceeded", async () => {
  // 20 men need all 5 rooms. The approved reservation above already uses 1 room on the same nights.
  const { reference_code } = await createReservation(db, request({ email: "a2@example.com", male_count: 20 }));
  const id = await idOf(reference_code);
  await assert.rejects(changeReservationStatus(db, id, { action: "approve" }), isStatus(409));
  const stillPending = await getReservationForAdmin(db, id);
  assert.equal(stillPending.status, "pending");
});

test("cancelling an approved reservation frees its rooms", async () => {
  const { reference_code } = await createReservation(db, request({ email: "a3@example.com", arrival_date: plusDays(80), departure_date: plusDays(82), male_count: 20 }));
  const id = await idOf(reference_code);
  await changeReservationStatus(db, id, { action: "approve" });
  let [cat] = await getAvailability(db, { arrival: plusDays(80), departure: plusDays(82), categoryId: menId });
  assert.equal(cat.rooms_left, 0);
  await changeReservationStatus(db, id, { action: "cancel" });
  [cat] = await getAvailability(db, { arrival: plusDays(80), departure: plusDays(82), categoryId: menId });
  assert.equal(cat.rooms_left, 5);
});

test("invalid status changes are rejected with 400", async () => {
  const { reference_code } = await createReservation(db, request({ email: "a4@example.com", arrival_date: plusDays(100), departure_date: plusDays(101) }));
  const id = await idOf(reference_code);
  await changeReservationStatus(db, id, { action: "decline", note: "No rooms for those dates." });
  await assert.rejects(changeReservationStatus(db, id, { action: "approve" }), isStatus(400));
  await assert.rejects(changeReservationStatus(db, id, { action: "cancel" }), isStatus(400));
});

test("unknown reservation returns 404", async () => {
  await assert.rejects(
    changeReservationStatus(db, "00000000-0000-4000-8000-000000000000", { action: "approve" }),
    isStatus(404),
  );
});

test("request info, then the guest updates and the request returns to pending", async () => {
  const { reference_code } = await createReservation(db, request({ email: "a5@example.com", arrival_date: plusDays(120), departure_date: plusDays(122) }));
  const id = await idOf(reference_code);

  // The guest cannot update before staff ask for information
  await assert.rejects(updateReservationByGuest(db, reference_code, { email: "a5@example.com", male_count: 3 }), isStatus(400));

  const asked = await changeReservationStatus(db, id, { action: "request_info", note: "Please confirm the number of guests." });
  assert.equal(asked.status, "info_requested");
  const seen = await lookupReservation(db, reference_code, "a5@example.com");
  assert.equal(seen.decision_note, "Please confirm the number of guests.");

  // Wrong email is treated as not found
  await assert.rejects(updateReservationByGuest(db, reference_code, { email: "other@example.com", male_count: 3 }), isStatus(404));

  const result = await updateReservationByGuest(db, reference_code, { email: "a5@example.com", male_count: 3, phone: "+54 11 4444 9999" });
  assert.equal(result.status, "pending");
  const after = await getReservationForAdmin(db, id);
  assert.equal(after.status, "pending");
  assert.equal(after.male_count, 3);
  assert.equal(after.phone, "+54 11 4444 9999");
  assert.equal(after.decision_note, null);
});

test("guest updates are validated", async () => {
  const { reference_code } = await createReservation(db, request({ email: "a6@example.com", arrival_date: plusDays(130), departure_date: plusDays(132) }));
  const id = await idOf(reference_code);
  await changeReservationStatus(db, id, { action: "request_info", note: "Check dates." });
  await assert.rejects(updateReservationByGuest(db, reference_code, { email: "a6@example.com", departure_date: plusDays(130) }), ZodError);
  await assert.rejects(updateReservationByGuest(db, reference_code, { email: "a6@example.com", female_count: 1 }), isStatus(400));
});

test("admin list filters by status", async () => {
  const approved = await listReservationsForAdmin(db, { status: "approved" });
  assert.ok(approved.length >= 1);
  assert.ok(approved.every((r) => r.status === "approved"));
  const all = await listReservationsForAdmin(db, {});
  assert.ok(all.length > approved.length);
  assert.ok(all[0].full_name && all[0].category_name);
});