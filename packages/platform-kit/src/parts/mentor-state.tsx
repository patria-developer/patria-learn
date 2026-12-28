import { StateMark } from "#lib/state-mark";

/** Whether a mentor takes new sessions: a small leaf and the words for it, so color never says it alone. */
export function MentorState({ open }: { open: boolean }) {
  return <StateMark mark={open ? "bg-brand-sky" : "border-2 border-input"}>{open ? "Open for sessions" : "Closed for new sessions"}</StateMark>;
}
