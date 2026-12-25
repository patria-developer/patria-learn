import type { ReactNode } from "react";

export type DoneNoteProps = {
  /** What happened. Empty while nothing has, and then nothing shows: it has to be on the page already, or a screen reader isn't told. */
  text?: string;
  /** Where to go from here. */
  children?: ReactNode;
};

/** The answer that something worked, next to what was pressed. */
export function DoneNote({ text, children }: DoneNoteProps) {
  return (
    <div role="status" className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1 text-ui font-semibold text-success empty:sr-only">
      {text && <span>{text}</span>}
      {text && children}
    </div>
  );
}
