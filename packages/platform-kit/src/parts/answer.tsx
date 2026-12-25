import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type AnswerProps = {
  /** It did not work. Say what to do next. */
  bad?: boolean;
  /** What happened, in the words of the button, then what to do next: a sentence, and links if there are any. Nothing until then. */
  children?: ReactNode;
};

/** The line a page answers with after you did something. Keep it on the page while it is empty, so a screen reader hears what appears in it. */
export function Answer({ bad, children }: AnswerProps) {
  return (
    <p role="status" className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-ui font-semibold empty:sr-only", bad ? "text-destructive" : "text-success")}>
      {children}
    </p>
  );
}
