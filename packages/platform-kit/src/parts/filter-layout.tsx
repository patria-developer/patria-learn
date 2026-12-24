import type { ReactNode } from "react";
import { SkipLink } from "#parts/skip-link";

/** For a page with a list to narrow down. Use it in a page, not in a layout.tsx. */
export type FilterLayoutProps = {
  /** FilterLists. On a screen without room for them they are left out, so put QuickFilters in a FilterRows for those. */
  filters: ReactNode;
  /** Names the column for screen readers. */
  label?: string;
  /** A Page. */
  children: ReactNode;
};

/** The filters stand beside the page and stay in view, like the list of lessons beside a lesson. */
export function FilterLayout({ filters, label = "Filters", children }: FilterLayoutProps) {
  return (
    <div className="grid w-full flex-1 grid-cols-1 lg:grid-cols-[16.25rem_minmax(0,1fr)] print:block">
      <section aria-label={label} className="border-r bg-muted max-lg:hidden print:hidden">
        <SkipLink />
        {/* The 4rem are the site's header: without them the end of the filters is below the screen. */}
        <div className="sticky top-0 flex max-h-[calc(100dvh-4rem)] flex-col gap-5 overflow-y-auto px-3 py-5 [scrollbar-width:thin]">{filters}</div>
      </section>
      <div className="flex min-w-0 flex-col">{children}</div>
    </div>
  );
}

/** The same choices as rows, only where the FilterLayout has no room for its column. */
export function FilterRows({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col items-start gap-2 lg:hidden">{children}</div>;
}
