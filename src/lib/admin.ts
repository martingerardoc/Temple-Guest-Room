import type { Queryable } from "./db";
import { AppError } from "./errors";
import { getAvailability } from "./availability";
import { assertTransition, type ReservationStatus } from "./status";

export type StatusAction = "approve" | "decline" | "request_info" | "cancel";

const TARGET_STATUS: Record<StatusAction, ReservationStatus> = {
  approve: "approved",
  decline: "declined",
  request_info: "info_requested",
  cancel: "cancelled",
};

const ADMIN_SELECT = `
  SELECT r.id, r.reference_code, r.status,
         to_char(r.arrival_date, 'YYYY-MM-DD') AS arrival_date,
         to_char(r.departure_date, 'YYYY-MM-DD') AS departure_date,
         r.male_count, r.female_count, r.guest_count, r.rooms_needed,
         r.is_available_on_submit, r.guest_notes, r.decision_note,
         to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
         to_char(r.decided_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS decided_at,
         g.full_name, g.email, g.phone, rc.name AS category_name
  FROM reservations r
  JOIN guests g ON g.id = r.guest_id
  JOIN room_categories rc ON rc.id = r.room_category_id`;

export async function listReservationsForAdmin(
  db: Queryable,
  filters: { status?: string; from?: string; to?: string },
) {
  const { rows } = await db.query(
    `${ADMIN_SELECT}
     WHERE ($1::text IS NULL OR r.status = $1)
       AND ($2::date IS NULL OR r.arrival_date >= $2::date)
       AND ($3::date IS NULL OR r.arrival_date <= $3::date)
     ORDER BY r.created_at DESC
     LIMIT 200`,
    [filters.status ?? null, filters.from ?? null, filters.to ?? null],
  );
  return rows;
}

export async function getReservationForAdmin(db: Queryable, id: string) {
  const { rows } = await db.query(`${ADMIN_SELECT} WHERE r.id = $1`, [id]);
  if (!rows[0]) throw new AppError(404, "Reservation not found.");
  return rows[0];
}

/**
 * Approve, decline, request more information, or cancel. Call inside a transaction.
 * Approval locks the room category, rechecks every night, and returns 409 if capacity would be exceeded,
 * so two staff members cannot approve reservations that together exceed the rooms.
 */
export async function changeReservationStatus(
  db: Queryable,
  id: string,
  opts: { action: StatusAction; note?: string; staffUserId?: string | null },
) {
  const { rows } = await db.query(
    `SELECT id, status, room_category_id, rooms_needed,
            to_char(arrival_date, 'YYYY-MM-DD') AS arrival_date,
            to_char(departure_date, 'YYYY-MM-DD') AS departure_date
     FROM reservations WHERE id = $1 FOR UPDATE`,
    [id],
  );
  const row = rows[0];
  if (!row) throw new AppError(404, "Reservation not found.");

  const target = TARGET_STATUS[opts.action];
  assertTransition(row.status, target); // 400 for an invalid status change

  if (opts.action === "approve") {
    await db.query(`SELECT id FROM room_categories WHERE id = $1 FOR UPDATE`, [row.room_category_id]);
    const [availability] = await getAvailability(db, {
      arrival: row.arrival_date,
      departure: row.departure_date,
      categoryId: row.room_category_id,
    });
    if (!availability || availability.rooms_left < row.rooms_needed) {
      throw new AppError(409, "Not enough rooms are available for every night of this stay.");
    }
  }

  await db.query(
    `UPDATE reservations
     SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4
     WHERE id = $1`,
    [id, target, opts.staffUserId ?? null, opts.note ?? null],
  );
  return getReservationForAdmin(db, id);
}