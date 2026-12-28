import { StateMark } from "#lib/state-mark";

export type SessionStateKind = "pending" | "confirmed" | "declined" | "cancelled" | "completed" | "not-answered";

const words: Record<SessionStateKind, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
  completed: "Completed",
  "not-answered": "Not answered",
};
const marks: Record<SessionStateKind, string> = {
  pending: "border-2 border-input",
  confirmed: "bg-brand-sky",
  declined: "bg-destructive",
  cancelled: "bg-destructive",
  completed: "bg-primary",
  "not-answered": "bg-input",
};

/** What became of a booked session: a small leaf and the word for it, so color never says it alone. */
export function SessionState({ state }: { state: SessionStateKind }) {
  return (
    <StateMark mark={marks[state]} bad={state === "declined" || state === "cancelled"}>
      {words[state]}
    </StateMark>
  );
}
