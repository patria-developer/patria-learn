import type { ReactNode } from "react";

/* Words inside a sentence, such as in a lesson. */

export function Strong({ children }: { children: ReactNode }) {
  return <strong>{children}</strong>;
}

export function Emphasis({ children }: { children: ReactNode }) {
  // The font has no italics, so the browser slants it, and the last letter leans into the space after it.
  return <em className="pr-[0.12em]">{children}</em>;
}

export function LineBreak() {
  return <br />;
}
