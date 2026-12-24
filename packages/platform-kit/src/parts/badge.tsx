import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type BadgeTone = "primary" | "secondary" | "outline" | "muted" | "danger";

const tones: Record<BadgeTone, string> = {
  primary: "bg-primary text-primary-foreground",
  secondary: "bg-secondary text-secondary-foreground",
  outline: "border-outline text-foreground",
  muted: "bg-muted text-muted-foreground",
  danger: "bg-destructive text-destructive-foreground",
};

export type BadgeProps = { tone?: BadgeTone; dot?: boolean; children: ReactNode };

export function Badge({ tone = "secondary", dot, children }: BadgeProps) {
  return (
    <span className={cn("inline-flex max-w-full items-center gap-[5px] rounded-full border border-transparent px-[9px] py-[5px] text-[0.78125rem] font-semibold leading-none", tones[tone])}>
      {dot && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />}
      <span className="truncate py-[0.08em]">{children}</span>
    </span>
  );
}
