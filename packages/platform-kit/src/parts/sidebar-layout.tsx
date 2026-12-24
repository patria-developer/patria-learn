import type { ReactNode } from "react";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { SkipLink } from "#parts/skip-link";

/** Use it in a page, not in a layout.tsx. Next keeps a layout when you go to another page, and with it the open list. */
export type SidebarLayoutProps = {
  /** Usually a LessonList. On a phone it is folded away above the page. */
  sidebar: ReactNode;
  /** What opens the sidebar on a phone. */
  sidebarLabel?: string;
  /** A Page. */
  children: ReactNode;
};

/** The sidebar stays in view while the page scrolls, and scrolls by itself when it is longer than the screen. */
export function SidebarLayout({ sidebar, sidebarLabel = "All lessons", children }: SidebarLayoutProps) {
  return (
    // The rows keep the folded sidebar short on a phone, also when the page is short.
    // The header and footer look for this to line up with it.
    <div data-sidebar-layout="" className="grid w-full flex-1 grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-[16.25rem_minmax(0,1fr)] md:grid-rows-1 print:block">
      <section aria-label={sidebarLabel} className="min-w-0 border-b bg-muted px-3 py-2 md:contain-size md:border-r md:border-b-0 md:p-0 print:hidden">
        {/* A way past the list of lessons for a keyboard. Inside a landmark, as all of a page should be. */}
        <SkipLink />
        {/* The sidebar is drawn twice, and only one copy shows. A closed details needs no script. */}
        <details className="md:hidden">
          <summary className="cursor-pointer rounded-md px-2 py-2 text-sm font-semibold pointer-coarse:py-3">{sidebarLabel}</summary>
          {/* As wide as the screen, or the edge of the box cuts off the focus ring. */}
          <ScrollToCurrent className="-mx-3 max-h-[70dvh] scroll-py-2 overflow-y-auto px-3 pt-2 pb-1">{sidebar}</ScrollToCurrent>
        </details>
        {/* As tall as the page at most, so a long list doesn't make it longer. The 4rem are the site's header: without
            them the end of the list is below the screen. */}
        <ScrollToCurrent className="sticky top-0 max-h-[min(100%,calc(100dvh-4rem))] scroll-py-2 overflow-y-auto px-3 py-4 [scrollbar-width:thin] max-md:hidden">{sidebar}</ScrollToCurrent>
      </section>
      <div className="flex min-w-0 flex-col">{children}</div>
    </div>
  );
}
