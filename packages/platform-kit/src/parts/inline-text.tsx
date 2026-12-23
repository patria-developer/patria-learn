import type { ReactNode } from "react";
import { emphasisClasses } from "#lib/lesson-classes";

/* Words inside a sentence, such as in a lesson. */

export function Strong({ children }: { children: ReactNode }) {
  return <strong>{children}</strong>;
}

export function Emphasis({ children }: { children: ReactNode }) {
  return <em className={emphasisClasses}>{children}</em>;
}

export function LineBreak() {
  return <br />;
}
