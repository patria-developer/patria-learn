import { CircleAlert, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type AlertProps = { tone?: "info" | "danger"; title: string; children?: ReactNode };

/** A message that stays on the page. */
export function Alert({ tone = "info", title, children }: AlertProps) {
  const danger = tone === "danger";
  const Glyph = danger ? CircleAlert : Info;
  return (
    <div role={danger ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-lg border bg-card px-4 py-3.5 text-card-foreground", danger && "border-destructive text-destructive")}>
      <Glyph aria-hidden="true" className="mt-[3px] size-[18px] shrink-0" />
      <div className="min-w-0">
        <p className="text-[0.9375rem] font-bold">{title}</p>
        {children && <div className={cn("text-sm", danger ? "text-destructive" : "text-muted-foreground")}>{children}</div>}
      </div>
    </div>
  );
}
