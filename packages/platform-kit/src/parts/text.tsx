import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type TextProps = {
  size?: "lg" | "md" | "sm";
  tone?: "default" | "muted" | "danger";
  weight?: "normal" | "bold";
  /** Use "span" inside another line of text. */
  as?: "p" | "span";
  children: ReactNode;
};

const sizes = { lg: "text-card-title", md: "text-read", sm: "text-ui" };
const tones = { default: "", muted: "text-muted-foreground", danger: "text-destructive" };

export function Text({ size = "md", tone = "default", weight = "normal", as: Tag = "p", children }: TextProps) {
  return <Tag className={cn("min-w-0", sizes[size], tones[tone], weight === "bold" && "font-bold")}>{children}</Tag>;
}
