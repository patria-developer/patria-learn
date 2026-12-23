import type { ReactNode } from "react";
import { gaps, type Gap } from "#lib/gap";
import { cn } from "#lib/utils";

export type PageProps = {
  /** Written to data-page. The release check looks for it, so give it only once the data has loaded. */
  name?: string;
  width?: "wide" | "narrow";
  gap?: Gap;
  /** For a preview shown inside another page: draws a div, because a document has one main. */
  embedded?: boolean;
  children: ReactNode;
};

export function Page({ name, width = "wide", gap = "lg", embedded, children }: PageProps) {
  const Tag = embedded ? "div" : "main";
  return (
    <Tag
      data-page={name}
      className={cn("mx-auto flex w-full min-w-0 flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8", gaps[gap], width === "wide" ? "max-w-[1180px]" : "max-w-[760px]")}
    >
      {children}
    </Tag>
  );
}
