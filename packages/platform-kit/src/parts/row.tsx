import type { ReactNode } from "react";
import { gaps, type Gap } from "#lib/gap";
import { cn } from "#lib/utils";

export type { Gap };

export type RowProps = {
  gap?: Gap;
  align?: "start" | "center" | "end";
  justify?: "start" | "end" | "between";
  children: ReactNode;
};

const aligns = { start: "items-start", center: "items-center", end: "items-end" };
const justifies = { start: "justify-start", end: "justify-end", between: "justify-between" };

/** Things next to each other. They wrap when there isn't room. */
export function Row({ gap = "sm", align = "center", justify = "start", children }: RowProps) {
  return <div className={cn("flex min-w-0 flex-wrap", gaps[gap], aligns[align], justifies[justify])}>{children}</div>;
}
