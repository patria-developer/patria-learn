import { CircleAlert, Lock, SearchX, Sprout } from "lucide-react";
import type { ReactNode } from "react";

export type StateMessageProps = {
  kind: "empty" | "error" | "refused" | "not-found";
  /** What is going on, in one line. */
  title: string;
  /** What to do next, or who can open it. */
  description?: string;
  /** The one thing the reader can do about it. */
  action?: ReactNode;
  headingLevel?: 1 | 2 | 3;
};

const marks = { empty: Sprout, error: CircleAlert, refused: Lock, "not-found": SearchX };

/** For the empty, error, refused and not-found states of a screen or a list. */
export function StateMessage({ kind, title, description, action, headingLevel = 2 }: StateMessageProps) {
  const Title = `h${headingLevel}` as const;
  const Mark = marks[kind];
  return (
    <div role={kind === "error" ? "alert" : undefined} className="flex w-full min-w-0 flex-col items-center rounded-lg border border-dashed border-outline px-5 py-9 text-center">
      <span aria-hidden="true" className="mb-3 grid size-11 place-items-center rounded-[16px_8px_15px_0] bg-accent text-accent-foreground">
        <Mark className="size-5" />
      </span>
      <Title className="max-w-full text-card-title">{title}</Title>
      {description && <p className="mt-1.5 max-w-[min(52ch,100%)] text-read text-muted-foreground">{description}</p>}
      {action && <div className="mt-3.5 flex max-w-full flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
