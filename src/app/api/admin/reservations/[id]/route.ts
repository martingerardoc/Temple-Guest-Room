
import { pool, withTransaction } from "../../../../../lib/db";
import { requireAdmin } from "../../../../../lib/admin-auth";
import { AppError } from "../../../../../lib/errors";
import { errorResponse } from "../../../../../lib/http";
import { reservationId, statusActionInput } from "../../../../../lib/validation";
import {
  changeReservationStatus,
  getReservationForAdmin,
} from "../../../../../lib/admin";

type Context = { params: Promise<{ id: string }> };

// GET /api/admin/reservations/:id
export async function GET(request: Request, context: Context) {
  try {
    await requireAdmin();

    const id = reservationId.parse((await context.params).id);

    return Response.json(await getReservationForAdmin(pool, id));
  } catch (error) {
    return errorResponse(error);
  }
}

// PATCH /api/admin/reservations/:id
export async function PATCH(request: Request, context: Context) {
  try {
    const staff = await requireAdmin();

    const id = reservationId.parse((await context.params).id);

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      throw new AppError(400, "Request body must be valid JSON.");
    }

    const input = statusActionInput.parse(body);

    const updated = await withTransaction((db) =>
      changeReservationStatus(db, id, {
        action: input.action,
        note: input.note,
        staffUserId: staff.id,
      }),
    );

    return Response.json(updated);
  } catch (error) {
    return errorResponse(error);
  }
}
