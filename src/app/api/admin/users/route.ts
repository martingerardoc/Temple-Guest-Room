
import { pool } from "@/lib/db";
import { requireAdministrator } from "@/lib/admin-auth";
import { errorResponse } from "@/lib/http";
import { listUsers, createUser } from "@/lib/users";
import { AppError } from "@/lib/errors";

// GET /api/admin/users
// Lists internal accounts. Guests are stored separately.
export async function GET() {
  try {
    await requireAdministrator();

    return Response.json(await listUsers(pool));
  } catch (error) {
    return errorResponse(error);
  }
}

// POST /api/admin/users
// Creates an internal admin or staff account.
export async function POST(request: Request) {
  try {
    await requireAdministrator();

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      throw new AppError(400, "Request body must be valid JSON.");
    }

    const user = await createUser(pool, body);

    return Response.json(user, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
