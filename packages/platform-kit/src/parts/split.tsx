import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type SplitProps = {
  /** The smaller column. */
  side: ReactNode;
  /** Where the smaller column is. At the start it also comes first on a phone. Beside a long list it stays in view, and scrolls by itself when it is taller than the screen. */
  sideAt?: "start" | "end";
  children: ReactNode;
};

/** Two columns, for a page of medium width. Below each other on a small screen. */
export function Split({ side, sideAt = "end", children }: SplitProps) {
  const first = sideAt === "start";
  const small = <div className={cn("flex min-w-0 flex-col", first && "lg:sticky lg:top-5 lg:-m-1 lg:max-h-[calc(100dvh-2.5rem)] lg:overflow-y-auto lg:p-1 lg:[scrollbar-width:thin]")}>{side}</div>;
  return (
    <div className={cn("grid min-w-0 grid-cols-1 items-start gap-x-10 gap-y-8", first ? "lg:grid-cols-[24rem_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_24rem]")}>
      {first && small}
      <div className="flex min-w-0 flex-col gap-10">{children}</div>
      {!first && small}
    </div>
  );
}
