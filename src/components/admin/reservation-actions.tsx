
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ReservationStatus =
  | "pending"
  | "info_requested"
  | "approved"
  | "declined"
  | "cancelled";

type ReservationActionsProps = {
  reservationId: string;
  status: ReservationStatus;
};

type StatusAction = "approve" | "decline" | "request_info" | "cancel";

export default function ReservationActions({
  reservationId,
  status,
}: ReservationActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [noteAction, setNoteAction] = useState<
    "decline" | "request_info" | null
  >(null);

  async function executeAction(action: StatusAction, decisionNote?: string) {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/reservations/${reservationId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            ...(decisionNote ? { note: decisionNote } : {}),
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update reservation.");
      }

      setMessage("Reservation updated successfully.");
      setNote("");
      setNoteAction(null);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  function requestNote(action: "decline" | "request_info") {
    setMessage("");
    setNote("");
    setNoteAction(action);
  }

  async function submitNote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!note.trim() || !noteAction) return;

    await executeAction(noteAction, note.trim());
  }

  function confirmCancel() {
    if (window.confirm("Are you sure you want to cancel this reservation?")) {
      void executeAction("cancel");
    }
  }

  const buttonClass =
    "rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50";

  if (status === "declined" || status === "cancelled") {
    return <span className="text-xs text-slate-400">No actions available</span>;
  }

  return (
    <div className="min-w-48 space-y-3">
      <div className="flex flex-wrap gap-2">
        {status === "pending" && (
          <>
            <button
              type="button"
              disabled={loading}
              onClick={() => void executeAction("approve")}
              className={`${buttonClass} bg-green-100 text-green-800 hover:bg-green-200`}
            >
              Approve
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => requestNote("decline")}
              className={`${buttonClass} bg-red-100 text-red-800 hover:bg-red-200`}
            >
              Decline
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => requestNote("request_info")}
              className={`${buttonClass} bg-blue-100 text-blue-800 hover:bg-blue-200`}
            >
              Request information
            </button>
          </>
        )}

        {status === "info_requested" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => requestNote("decline")}
            className={`${buttonClass} bg-red-100 text-red-800 hover:bg-red-200`}
          >
            Decline
          </button>
        )}

        {(status === "pending" || status === "info_requested" || status === "approved") && (
          <button
            type="button"
            disabled={loading}
            onClick={confirmCancel}
            className={`${buttonClass} bg-slate-100 text-slate-700 hover:bg-slate-200`}
          >
            Cancel
          </button>
        )}
      </div>

      {noteAction && (
        <form onSubmit={submitNote} className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            {noteAction === "decline"
              ? "Reason for declining"
              : "Information requested"}
          </label>

          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            rows={3}
            required
            disabled={loading}
            placeholder="Enter a note..."
            className="w-full rounded-lg border border-slate-300 p-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading || !note.trim()}
              className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
            >
              {loading ? "Saving..." : "Submit"}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setNoteAction(null);
                setNote("");
                setMessage("");
              }}
              className={`${buttonClass} bg-slate-100 text-slate-700 hover:bg-slate-200`}
            >
              Close
            </button>
          </div>
        </form>
      )}

      {loading && (
        <p className="text-xs text-slate-500">Updating reservation...</p>
      )}

      {message && (
        <p
          role="status"
          className={`text-xs ${
            message === "Reservation updated successfully."
              ? "text-green-700"
              : "text-red-700"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
