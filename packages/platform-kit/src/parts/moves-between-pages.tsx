import type { ReactNode } from "react";

export type MovesBetweenPagesProps = {
  /** The same name on two pages, and what has it moves from its place on the one to its place on the other. */
  name: string;
  children: ReactNode;
};

/** A box that keeps its place in the movement between pages. The style sheet decides how, and whether, anything moves. */
export function MovesBetweenPages({ name, children }: MovesBetweenPagesProps) {
  return (
    <div className="min-w-0" style={{ viewTransitionName: name }}>
      {children}
    </div>
  );
}
