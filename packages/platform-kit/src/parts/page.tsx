import type { ReactNode } from "react";
import { gaps, type Gap } from "#lib/gap";
import { cn } from "#lib/utils";

export type { Gap };

export type PageProps = {
  /** Written to data-page. The release check looks for it, so give it only once the data has loaded. */
  name?: string;
  /** Narrow for reading and forms, medium for a page in two columns, wide for a grid of cards. */
  width?: "wide" | "medium" | "narrow";
  gap?: Gap;
  /** For a preview shown inside another page: draws a div, because a document has one main. */
  embedded?: boolean;
  children: ReactNode;
};

const widths = { wide: "max-w-[112rem]", medium: "max-w-[72rem]", narrow: "max-w-[47.5rem]" };

export function Page({ name, width = "wide", gap = "lg", embedded, children }: PageProps) {
  const Tag = embedded ? "div" : "main";
  return (
    <Tag
      // Where the SkipLink goes. It takes the focus, but is no control, so it draws no ring.
      id={embedded ? undefined : "content"}
      tabIndex={embedded ? undefined : -1}
      data-page={name}
      className={cn("mx-auto flex w-full min-w-0 flex-1 flex-col px-4 outline-none py-6 sm:px-6 sm:py-8", gaps[gap], widths[width])}
    >
      {children}
    </Tag>
  );
}
