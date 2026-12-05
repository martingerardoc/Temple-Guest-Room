
import { pool, withTransaction } from "@/lib/db";
import { requireAdministrator } from "@/lib/admin-auth";
import { AppError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { userId } from "@/lib/user-validation";
import { updateUser } from "@/lib/users";

type Context = {
  params: Promise<{ id: string }>;
};

// PATCH /api/admin/users/:id
// Updates an internal user account.
export async function PATCH(request: Request, context: Context) {
  try {
    const administrator = await requireAdministrator();

    const id = userId.parse((await context.params).id);

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      throw new AppError(400, "Request body must be valid JSON.");
    }

    const updated = await withTransaction((db) =>
      updateUser(db, id, administrator.id, body),
    );

    return Response.json(updated);
  } catch (error) {
    return errorResponse(error);
  }
}

