// Usage: npm run db:verify
// Compares the live database with the ERD and prints PASS or FAIL for every check.
import { pool } from "../src/lib/db";
import { verifySchema } from "../src/lib/schema-check";

async function main() {
  const results = await verifySchema(pool);
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.check}: ${r.detail}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} checks passed.`);
  await pool.end();
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});