import { withTransaction } from "../../../../lib/db";
import { AppError } from "../../../../lib/errors";
import { errorResponse } from "../../../../lib/http";
import { updateReservationByGuest } from "../../../../lib/reservations";

// PATCH /api/reservations/TR-XXXXXXXX  (guest updates a request after staff asked for more information)
export async function PATCH(
  request: Request,
  context: { params: Promise<{ reference_code: string }> },
) {
  try {
    const { reference_code } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new AppError(400, "Request body must be valid JSON.");
    }
    const result = await withTransaction((db) => updateReservationByGuest(db, reference_code, body));
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}