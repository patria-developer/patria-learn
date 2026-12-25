import { cn } from "#lib/utils";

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
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-meta font-semibold", state === "taken-off" ? "text-destructive" : "text-foreground")}>
      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-[4px_4px_4px_1px]", marks[state])} />
      {words[state]}
    </span>
  );
}
