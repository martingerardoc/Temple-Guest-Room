import { pool } from "../../../../lib/db";
import { requireAdmin } from "../../../../lib/admin-auth";
import { errorResponse, searchParamsToObject } from "../../../../lib/http";
import { adminListQuery } from "../../../../lib/validation";
import { listReservationsForAdmin } from "../../../../lib/admin";

// GET /api/admin/reservations?status=pending&from=YYYY-MM-DD&to=YYYY-MM-DD   (all filters optional)
export async function GET(request: Request) {
  try {
    requireAdmin(request);
    const q = adminListQuery.parse(searchParamsToObject(request));
    return Response.json(await listReservationsForAdmin(pool, q));
  } catch (error) {
    return errorResponse(error);
  }
}