import type { ReactNode } from "react";
import { gaps, type Gap } from "#lib/gap";
import { cn } from "#lib/utils";

export type { Gap };

export type PageProps = {
  /** Written to data-page. The release check looks for it, so give it only once the data has loaded. */
  name?: string;
  /** Narrow for forms, medium for a page in two columns, wide for a grid of cards. Full is for the catalog and a course, column for the text of a lesson. */
  width?: "wide" | "medium" | "narrow" | "full" | "column";
  gap?: Gap;
  /** For a preview shown inside another page: draws a div, because a document has one main. */
  embedded?: boolean;
  children: ReactNode;
};

// Wide starts where the header starts, so a page of lists and columns has no empty sides until a very wide screen.
const widths = { wide: "max-w-[150rem] px-[clamp(1rem,2.5vw,3rem)] sm:px-[clamp(1rem,2.5vw,3rem)]", medium: "max-w-[72rem]", narrow: "max-w-[47.5rem]",
  // Full runs from side to side. Column is the text of a lesson, inside a layout that keeps the sides.
  full: "max-w-none px-[clamp(1rem,2.5vw,3rem)] pt-2 pb-12 sm:px-[clamp(1rem,2.5vw,3rem)] sm:pt-2 sm:pb-12", column: "max-w-[42.5rem] px-0 sm:px-0 pt-4 sm:pt-4" };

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
