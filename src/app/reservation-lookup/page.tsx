
"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

type ReservationStatus =
  | "pending"
  | "info_requested"
  | "approved"
  | "declined"
  | "cancelled";

type RoomCategory = {
  id: string;
  name: string;
  gender_restriction: "male" | "female" | "any";
  capacity_per_room: number;
  total_rooms: number;
};

type Reservation = {
  reference_code: string;
  status: ReservationStatus;
  arrival_date: string;
  departure_date: string;
  male_count: number;
  female_count: number;
  category_id: string;
  category_name: string;
  decision_note: string | null;
  guest_notes: string | null;
  full_name: string;
  phone: string;
};

type LookupForm = {
  reference_code: string;
  email: string;
};

type UpdateForm = {
  full_name: string;
  phone: string;
  category_id: string;
  arrival_date: string;
  departure_date: string;
  male_count: number;
  female_count: number;
  guest_notes: string;
};

const statusLabels: Record<ReservationStatus, string> = {
  pending: "Pending",
  info_requested: "Information requested",
  approved: "Approved",
  declined: "Rejected",
  cancelled: "Cancelled",
};

function parseError(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  return fallback;
}

export default function ReservationLookupPage() {
  const [lookup, setLookup] = useState<LookupForm>({
    reference_code: "",
    email: "",
  });

  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [categories, setCategories] = useState<RoomCategory[]>([]);
  const [updateForm, setUpdateForm] = useState<UpdateForm | null>(null);

  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");
    setSuccess("");
    setReservation(null);
    setUpdateForm(null);

    try {
      const params = new URLSearchParams({
        reference_code: lookup.reference_code.trim(),
        email: lookup.email.trim(),
      });

      const [reservationResponse, categoriesResponse] = await Promise.all([
        fetch(`/api/reservations/lookup?${params.toString()}`),
        fetch("/api/room-categories"),
      ]);

      const reservationPayload = await reservationResponse.json();
      const categoriesPayload = await categoriesResponse.json();

      if (!reservationResponse.ok) {
        throw new Error(
          parseError(reservationPayload, "Could not find reservation."),
        );
      }

      if (!categoriesResponse.ok) {
        throw new Error(
          parseError(categoriesPayload, "Could not load room categories."),
        );
      }

      const result = reservationPayload as Reservation;
      const categoryList = categoriesPayload as RoomCategory[];

      setReservation(result);
      setCategories(categoryList);

      setUpdateForm({
        full_name: result.full_name,
        phone: result.phone,
        category_id: result.category_id,
        arrival_date: result.arrival_date,
        departure_date: result.departure_date,
        male_count: result.male_count,
        female_count: result.female_count,
        guest_notes: result.guest_notes ?? "",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reservation || !updateForm) return;

    setUpdating(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/reservations/${encodeURIComponent(reservation.reference_code)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...updateForm,
            email: lookup.email.trim(),
          }),
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(
          parseError(payload, "Could not update reservation."),
        );
      }

      setSuccess(
        "Your updated request was submitted successfully. It is now pending review.",
      );

      // Refresh the reservation details after a successful update.
      const params = new URLSearchParams({
        reference_code: reservation.reference_code,
        email: lookup.email.trim(),
      });

      const refreshedResponse = await fetch(
        `/api/reservations/lookup?${params.toString()}`,
      );

      const refreshedPayload = await refreshedResponse.json();

      if (refreshedResponse.ok) {
        setReservation(refreshedPayload as Reservation);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setUpdating(false);
    }
  }

  function updateField<K extends keyof UpdateForm>(
    field: K,
    value: UpdateForm[K],
  ) {
    setUpdateForm((current) =>
      current ? { ...current, [field]: value } : current,
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 text-gray-900">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="text-center">
          <h1 className="text-3xl font-bold">
            Reservation Lookup
          </h1>
          <p className="mt-2 text-gray-600">
            Check the status of your Temple Guest Room reservation.
          </p>
  <Link
  href="/"
  className="mt-4 inline-block text-sm font-medium text-blue-700 hover:underline"
>
  Return to reservation form
</Link>
        </header>

        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-xl font-semibold">
            Find your reservation
          </h2>

          <form onSubmit={handleLookup} className="space-y-4">
            <div>
              <label
                htmlFor="reference_code"
                className="mb-1 block text-sm font-medium"
              >
                Reference code
              </label>
              <input
                id="reference_code"
                type="text"
                required
                maxLength={20}
                value={lookup.reference_code}
                onChange={(event) =>
                  setLookup({
                    ...lookup,
                    reference_code: event.target.value.toUpperCase(),
                  })
                }
                placeholder="TR-XXXXXXXX"
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-1 block text-sm font-medium"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                value={lookup.email}
                onChange={(event) =>
                  setLookup({ ...lookup, email: event.target.value })
                }
                placeholder="your@email.com"
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {loading ? "Searching..." : "Find reservation"}
            </button>
          </form>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4 text-green-800"
          >
            {success}
          </div>
        )}

        {reservation && (
          <section className="space-y-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">
                Reservation details
              </h2>

              <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-800">
                {statusLabels[reservation.status]}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm text-gray-500">Reference code</p>
                <p className="font-semibold">{reservation.reference_code}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Guest name</p>
                <p className="font-semibold">{reservation.full_name}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Room category</p>
                <p className="font-semibold">{reservation.category_name}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Phone</p>
                <p className="font-semibold">{reservation.phone}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Arrival date</p>
                <p className="font-semibold">{reservation.arrival_date}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Departure date</p>
                <p className="font-semibold">{reservation.departure_date}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Men</p>
                <p className="font-semibold">{reservation.male_count}</p>
              </div>

              <div>
                <p className="text-sm text-gray-500">Women</p>
                <p className="font-semibold">{reservation.female_count}</p>
              </div>
            </div>

            {reservation.decision_note && (
              <div className="rounded-lg bg-yellow-50 p-4">
                <h3 className="font-semibold text-yellow-900">
                  Message from staff
                </h3>
                <p className="mt-1 text-yellow-800">
                  {reservation.decision_note}
                </p>
              </div>
            )}

            {reservation.guest_notes && (
              <div>
                <h3 className="font-semibold">Your notes</h3>
                <p className="mt-1 whitespace-pre-wrap text-gray-700">
                  {reservation.guest_notes}
                </p>
              </div>
            )}

            {reservation.status === "info_requested" && updateForm && (
              <div className="border-t border-gray-200 pt-6">
                <h3 className="text-xl font-semibold">
                  Update your reservation
                </h3>

                <p className="mt-2 text-sm text-gray-600">
                  The staff requested additional information. Review your
                  details and submit the updated request.
                </p>

                <form onSubmit={handleUpdate} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium">
                      Full name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={updateForm.full_name}
                      onChange={(event) =>
                        updateField("full_name", event.target.value)
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      minLength={5}
                      maxLength={30}
                      value={updateForm.phone}
                      onChange={(event) =>
                        updateField("phone", event.target.value)
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium">
                      Room category
                    </label>
                    <select
                      required
                      value={updateForm.category_id}
                      onChange={(event) =>
                        updateField("category_id", event.target.value)
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2"
                    >
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        Arrival date
                      </label>
                      <input
                        type="date"
                        required
                        value={updateForm.arrival_date}
                        onChange={(event) =>
                          updateField("arrival_date", event.target.value)
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        Departure date
                      </label>
                      <input
                        type="date"
                        required
                        value={updateForm.departure_date}
                        onChange={(event) =>
                          updateField("departure_date", event.target.value)
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        Number of men
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        required
                        value={updateForm.male_count}
                        onChange={(event) =>
                          updateField("male_count", Number(event.target.value))
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        Number of women
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        required
                        value={updateForm.female_count}
                        onChange={(event) =>
                          updateField("female_count", Number(event.target.value))
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium">
                      Additional notes
                    </label>
                    <textarea
                      maxLength={500}
                      rows={4}
                      value={updateForm.guest_notes}
                      onChange={(event) =>
                        updateField("guest_notes", event.target.value)
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={updating}
                    className="w-full rounded-lg bg-green-700 px-4 py-3 font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                  >
                    {updating ? "Submitting..." : "Submit updated request"}
                  </button>
                </form>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
