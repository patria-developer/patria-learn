import type { ReactNode } from "react";
import { gaps, type Gap } from "#lib/gap";
import { cn } from "#lib/utils";

export type { Gap };

export type StackProps = { gap?: Gap; align?: "stretch" | "start" | "center"; children: ReactNode };

const aligns = { stretch: "items-stretch", start: "items-start", center: "items-center text-center" };

/** Things under each other. */
export function Stack({ gap = "md", align = "stretch", children }: StackProps) {
  return <div className={cn("flex min-w-0 flex-col", gaps[gap], aligns[align])}>{children}</div>;
}
