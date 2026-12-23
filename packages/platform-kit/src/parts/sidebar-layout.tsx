import type { ReactNode } from "react";

export type SidebarLayoutProps = {
  /** Usually a LessonList. On a phone it sits above the page. */
  sidebar: ReactNode;
  /** A Page. */
  children: ReactNode;
};

export function SidebarLayout({ sidebar, children }: SidebarLayoutProps) {
  return (
    <div className="grid w-full flex-1 grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="min-w-0 border-b bg-muted px-3 py-4 md:border-r md:border-b-0">{sidebar}</div>
      <div className="flex min-w-0 flex-col">{children}</div>
    </div>
  );
}
