import type { ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { cn } from "#lib/utils";
import { SkipLink } from "#parts/skip-link";

/** Use it in a page, not in a layout.tsx. Next keeps a layout when you go to another page, and with it the open list. */
export type SidebarLayoutProps = {
  /** Usually a LessonList. */
  sidebar: ReactNode;
  /** The name of the list's region, and what opens it on a phone. */
  sidebarLabel?: string;
  /**
   * On a phone the list is in a sheet of this id, which a LessonHeader with the same `outlineId` opens. Without it the
   * list is folded away above the page.
   */
  sheetId?: string;
  /** At the right edge on a wide screen, such as a LessonAside. Needs `sheetId`. */
  beside?: ReactNode;
  /** A Page. With `sheetId`, one of width "column". */
  children: ReactNode;
};

/**
 * A lesson page: the list at the left, the text, and what comes next at the right. From 112.5rem on it runs from side
 * to side. The list stays in view while the page scrolls, and scrolls by itself when it is longer than the screen.
 */
export function SidebarLayout({ sidebar, sidebarLabel = "All lessons", sheetId, beside, children }: SidebarLayoutProps) {
  return (
    <div
      data-sidebar-layout=""
      // The rows keep the folded list short on a phone, also when the page is short.
      className={cn(
        "grid w-full min-w-0 flex-1 grid-cols-1 min-[64rem]:grid-rows-1 print:block",
        sheetId
          ? "px-4 sm:px-[clamp(1rem,2.5vw,3rem)] min-[64rem]:grid-cols-[17.5rem_minmax(0,42.5rem)] min-[64rem]:justify-center min-[64rem]:gap-x-12 min-[78rem]:grid-cols-[minmax(15rem,17.5rem)_minmax(0,36.5rem)_minmax(11rem,13rem)] min-[78rem]:gap-x-10 min-[93.75rem]:grid-cols-[19rem_minmax(0,42.5rem)_16rem] min-[93.75rem]:gap-x-14 min-[112.5rem]:grid-cols-[22rem_minmax(0,1fr)_18rem] min-[112.5rem]:justify-stretch min-[112.5rem]:gap-x-18"
          : "grid-rows-[auto_1fr] min-[64rem]:grid-cols-[17.5rem_minmax(0,1fr)]",
      )}
    >
      <section aria-label={sidebarLabel} className={cn("min-w-0 min-[64rem]:contain-size print:hidden", sheetId ? "max-[64rem]:hidden" : "max-[64rem]:border-b max-[64rem]:px-3 max-[64rem]:py-2 min-[64rem]:px-3")}>
        {/* A way past the list of lessons for a keyboard. Inside a landmark, as all of a page should be. */}
        <SkipLink />
        {/* The list is drawn twice, and only one copy shows. A closed details needs no script. */}
        {!sheetId && (
          <details className="min-[64rem]:hidden">
            <summary className="cursor-pointer rounded-md px-2 py-2 text-ui font-semibold pointer-coarse:py-3">{sidebarLabel}</summary>
            <ScrollToCurrent className="-mx-3 max-h-[70dvh] overflow-y-auto px-3">{sidebar}</ScrollToCurrent>
          </details>
        )}
        {/* As tall as the page at most, so a long list doesn't make it longer. The 6rem are the site's header and the
            room above the list: without them its end is below the screen. */}
        <div className="sticky top-6 flex max-h-[min(100%,calc(100dvh-6rem))] flex-col pt-4 [view-transition-name:outline] max-[64rem]:hidden">{sidebar}</div>
      </section>
      <div className="flex min-w-0 flex-col">{children}</div>
      {beside && sheetId && (
        <div className="min-w-0 max-[78rem]:hidden min-[78rem]:contain-size print:hidden">
          <div className="sticky top-6 max-h-[min(100%,calc(100dvh-3rem))] overflow-y-auto px-1 pt-10 [scrollbar-width:thin]">{beside}</div>
        </div>
      )}
      {/* The list on a phone: a sheet from the bottom. A popover, so it opens and closes without a script. */}
      {sheetId && (
        <div
          id={sheetId}
          popover="auto"
          role="dialog"
          aria-label="Lessons"
          className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[min(80dvh,44rem)] w-full max-w-[34rem] flex-col rounded-t-[20px] border-0 bg-popover p-0 text-popover-foreground shadow-dialog backdrop:bg-overlay open:flex open:animate-in open:slide-in-from-bottom min-[64rem]:hidden! min-[64rem]:backdrop:hidden print:hidden"
        >
          <div className="flex shrink-0 items-center justify-between gap-4 py-2 pr-3 pl-5">
            <p className="text-card-title font-extrabold">Lessons</p>
            <button type="button" popoverTarget={sheetId} popoverTargetAction="hide" className={buttonClasses({ size: "sm" })}>
              Close
            </button>
          </div>
          <div className="flex min-h-0 flex-col px-3 pb-3">{sidebar}</div>
        </div>
      )}
    </div>
  );
}
