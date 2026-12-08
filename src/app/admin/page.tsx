
import { Suspense } from "react";
import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { listReservationsForAdmin } from "@/lib/admin";
import ReservationActions from "@/components/admin/reservation-actions";
import { requireAdmin } from "@/lib/admin-auth";
import { AppError } from "@/lib/errors";

async function AdminContent() {
    const session = await auth();

  if (!session?.user?.id) {
    redirect("/admin/login");
  }

  let currentUser;

  try {
    currentUser = await requireAdmin();
  } catch (error) {
    if (
      error instanceof AppError &&
      (error.status === 401 || error.status === 403)
    ) {
      redirect("/admin/login");
    }

    throw error;
  }

  const reservations = await listReservationsForAdmin(pool, {});

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-[1600px]">
        <header className="mb-8 flex flex-col justify-between gap-4 rounded-xl bg-white p-6 shadow-sm sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Reservation Management
            </h1>

            <p className="mt-1 text-sm text-slate-600">
              Buenos Aires Temple Guest Room
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-900">
                {session.user.name}
              </p>

              <p className="text-xs capitalize text-slate-500">
                {currentUser.role}
              </p>
            </div>

            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/admin/login" });
              }}
            >
              <button
                type="submit"
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Sign out
              </button>
            </form>
          </div>
        </header>

        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total reservations</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {reservations.length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Pending</p>
            <p className="mt-2 text-3xl font-bold text-amber-600">
              {reservations.filter((item) => item.status === "pending").length}
            </p>
          </div>

          <div className="rounded-xl bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Approved</p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {reservations.filter((item) => item.status === "approved").length}
            </p>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-5">
            <h2 className="text-lg font-semibold text-slate-900">
              Reservations
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Latest reservation requests
            </p>
          </div>

          {reservations.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No reservations found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-6 py-3 font-medium">Reference</th>
                    <th className="px-6 py-3 font-medium">Guest</th>
                    <th className="px-6 py-3 font-medium">Arrival</th>
                    <th className="px-6 py-3 font-medium">Departure</th>
                    <th className="px-6 py-3 font-medium">Category</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="min-w-64 px-6 py-3 font-medium">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {reservations.map((reservation) => (
                    <tr key={reservation.id}>
                      <td className="whitespace-nowrap px-6 py-4 font-medium text-slate-900">
                        {reservation.reference_code}
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900">
                          {reservation.full_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {reservation.email}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-6 py-4">
                        {reservation.arrival_date}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4">
                        {reservation.departure_date}
                      </td>

                      <td className="px-6 py-4">
                        {reservation.category_name}
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                          {reservation.status}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <ReservationActions
                          reservationId={reservation.id}
                          status={reservation.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-100">
          <p className="text-slate-600">Loading reservation management...</p>
        </main>
      }
    >
      <AdminContent />
    </Suspense>
  );
}

