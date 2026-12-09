import type { Queryable } from "./db";

export interface SchemaCheck {
  check: string;
  ok: boolean;
  detail: string;
}

/** The structure approved in the ERD. Update here if the ERD changes. */
const EXPECTED_COLUMNS: Record<string, string[]> = {
    users: ["id", "name", "email", "password_hash", "role", "is_active", "created_at"],
  guests: ["id", "full_name", "email", "phone", "created_at"],
  room_categories: ["id", "name", "gender_restriction", "capacity_per_room", "total_rooms", "is_active"],
  reservations: [
    "id", "reference_code", "guest_id", "room_category_id", "arrival_date", "departure_date",
    "male_count", "female_count", "guest_count", "rooms_needed", "status", "is_available_on_submit",
    "guest_notes", "decided_by", "decided_at", "decision_note", "created_at", "updated_at",
  ],
};

const EXPECTED_FOREIGN_KEYS: [string, string, string][] = [
  ["reservations", "guest_id", "guests"],
  ["reservations", "room_category_id", "room_categories"],
  ["reservations", "decided_by", "users"],
];

const EXPECTED_UNIQUE: [string, string][] = [
  ["users", "email"],
  ["guests", "email"],
  ["room_categories", "name"],
  ["reservations", "reference_code"],
];

const EXPECTED_INDEXES = ["reservations_availability_idx", "reservations_status_idx"];

const EXPECTED_CHECKS: [string, string, string][] = [
  ["reservations", "departure_date > arrival_date", "departure is after arrival"],
  ["reservations", "'info_requested'", "status allows the five statuses"],
  ["reservations", "male_count + female_count >= 1", "at least one guest"],
  ["reservations", "rooms_needed >= 1", "at least one room needed"],
  ["room_categories", "'male'", "gender restriction values"],
  ["room_categories", "capacity_per_room >= 1", "capacity per room is at least 1"],
];

/** Compares the live database with the ERD and returns one result per check. */
export async function verifySchema(db: Queryable): Promise<SchemaCheck[]> {
  const results: SchemaCheck[] = [];

  const { rows: columnRows } = await db.query(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`,
  );
  for (const [table, expected] of Object.entries(EXPECTED_COLUMNS)) {
    const actual = columnRows.filter((r) => r.table_name === table).map((r) => r.column_name as string);
    if (actual.length === 0) {
      results.push({ check: `Table ${table}`, ok: false, detail: "table is missing" });
      continue;
    }
    const missing = expected.filter((c) => !actual.includes(c));
    const extra = actual.filter((c) => !expected.includes(c));
    results.push({
      check: `Table ${table} columns`,
      ok: missing.length === 0 && extra.length === 0,
      detail:
        missing.length === 0 && extra.length === 0
          ? `${expected.length} columns match the ERD`
          : `${missing.length ? "missing: " + missing.join(", ") : ""}${missing.length && extra.length ? "; " : ""}${extra.length ? "not in ERD: " + extra.join(", ") : ""}`,
    });
  }

  const { rows: fkRows } = await db.query(
    `SELECT c.conrelid::regclass::text AS tbl, a.attname AS col, c.confrelid::regclass::text AS ref
     FROM pg_constraint c
     JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
     WHERE c.contype = 'f'`,
  );
  for (const [table, column, ref] of EXPECTED_FOREIGN_KEYS) {
    const found = fkRows.some((r) => r.tbl === table && r.col === column && r.ref === ref);
    results.push({
      check: `Foreign key ${table}.${column} -> ${ref}`,
      ok: found,
      detail: found ? "present" : "missing",
    });
  }

  const { rows: indexRows } = await db.query(
    `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'`,
  );
  for (const [table, column] of EXPECTED_UNIQUE) {
    const found = indexRows.some(
      (r) => r.indexdef.includes("UNIQUE") && r.indexdef.includes(`.${table} `) && r.indexdef.includes(`(${column})`),
    );
    results.push({ check: `Unique ${table}.${column}`, ok: found, detail: found ? "present" : "missing" });
  }
  for (const name of EXPECTED_INDEXES) {
    const found = indexRows.some((r) => r.indexname === name);
    results.push({ check: `Index ${name}`, ok: found, detail: found ? "present" : "missing" });
  }

  const { rows: checkRows } = await db.query(
    `SELECT conrelid::regclass::text AS tbl, pg_get_constraintdef(oid) AS def
     FROM pg_constraint WHERE contype = 'c'`,
  );
  for (const [table, snippet, label] of EXPECTED_CHECKS) {
    const found = checkRows.some(
      (r) => r.tbl === table && String(r.def).replace(/[()]/g, "").includes(snippet),
    );
    results.push({ check: `Rule on ${table}: ${label}`, ok: found, detail: found ? "present" : "missing" });
  }

  const { rows: countRows } = await db.query(`SELECT count(*)::int AS n FROM room_categories WHERE is_active`).catch(() => ({ rows: [{ n: 0 }] }));
  results.push({
    check: "Room categories loaded",
    ok: countRows[0].n > 0,
    detail: `${countRows[0].n} active categories (confirm they are the real ones, not the sample seed)`,
  });

  return results;
}