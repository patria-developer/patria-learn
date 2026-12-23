import type { ReactNode } from "react";

/** Use it in a page, not in a layout.tsx. Next keeps a layout when you go to another page, and with it the open list. */
export type SidebarLayoutProps = {
  /** Usually a LessonList. On a phone it is folded away above the page. */
  sidebar: ReactNode;
  /** What opens the sidebar on a phone. */
  sidebarLabel?: string;
  /** A Page. */
  children: ReactNode;
};

export function SidebarLayout({ sidebar, sidebarLabel = "All lessons", children }: SidebarLayoutProps) {
  return (
    // The rows keep the folded sidebar short on a phone, also when the page is short.
    <div className="grid w-full flex-1 grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-[260px_minmax(0,1fr)] md:grid-rows-1">
      <div className="min-w-0 border-b bg-muted px-3 py-2 md:border-r md:border-b-0 md:py-4">
        {/* The sidebar is drawn twice, and only one copy shows. A closed details needs no script. */}
        <details className="md:hidden">
          <summary className="cursor-pointer rounded-md px-2 py-2 text-sm font-semibold">{sidebarLabel}</summary>
          <div className="pt-2">{sidebar}</div>
        </details>
        <div className="max-md:hidden">{sidebar}</div>
      </div>
      <div className="flex min-w-0 flex-col">{children}</div>
    </div>
  );
}
