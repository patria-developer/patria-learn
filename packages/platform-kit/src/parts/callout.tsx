import type { ReactNode } from "react";
import { calloutClasses } from "#lib/lesson-classes";

export function Callout({ children }: { children: ReactNode }) {
  return (
    <div dir="auto" className={calloutClasses}>
      {children}
    </div>
  );
}
