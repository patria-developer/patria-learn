import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type AlertProps = { tone?: "info" | "danger"; title: string; children?: ReactNode };

/** A banner: something true about the whole page. Tint for news, red for a block. */
export function Alert({ tone = "info", title, children }: AlertProps) {
  const danger = tone === "danger";
  return (
    // The edge shows only in high contrast, where the ground is gone.
    <div role={danger ? "alert" : "status"} className={cn("flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-leaf border border-transparent px-4 py-3 text-ui", danger ? "bg-destructive-soft text-destructive" : "bg-accent text-accent-foreground")}>
      <p className="max-w-full min-w-0 font-bold">{title}</p>
      {children && <div className="max-w-full min-w-0">{children}</div>}
    </div>
  );
}
