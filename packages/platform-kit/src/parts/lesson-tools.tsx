import type { ReactNode } from "react";

/** Under a lesson's text: what a member who is signed in can do with it. Not on paper. */
export function LessonTools({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-4 print:hidden">{children}</div>;
}
