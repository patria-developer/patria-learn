import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type HoldProps = {
  /** While true, what's inside can be read but not used. Say above it why, and how to go on. */
  when: boolean;
  children: ReactNode;
};

/** For a form that has to wait for an answer to a question first. */
export function Hold({ when, children }: HoldProps) {
  return (
    <div inert={when} data-held={when || undefined} className={cn("flex min-w-0 flex-col gap-6", when && "opacity-60")}>
      {children}
    </div>
  );
}
