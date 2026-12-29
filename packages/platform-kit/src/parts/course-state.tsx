import { StateMark } from "#lib/state-mark";

export type CourseStateKind = "draft" | "published" | "unpublished" | "taken-off";

const words: Record<CourseStateKind, string> = { draft: "Draft", published: "Published", unpublished: "Unpublished", "taken-off": "Taken off" };
const marks: Record<CourseStateKind, string> = {
  draft: "border-2 border-input",
  published: "bg-brand-sky",
  unpublished: "bg-input",
  "taken-off": "bg-destructive",
};

/** Where a course is: a small leaf and the word for it, so color never says it alone. */
export function CourseState({ state }: { state: CourseStateKind }) {
  return (
    <StateMark mark={marks[state]} bad={state === "taken-off"}>
      {words[state]}
    </StateMark>
  );
}
