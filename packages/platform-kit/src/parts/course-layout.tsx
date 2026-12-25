import type { ReactNode } from "react";

export type CourseLayoutProps = {
  /** Usually a CourseHeader. On a wide screen it stays at the left while the lessons scroll. */
  header: ReactNode;
  /** The lessons, and what follows them. */
  children: ReactNode;
};

/** A course page: what the course is at the left, what is in it at the right. Below each other on a small screen. */
export function CourseLayout({ header, children }: CourseLayoutProps) {
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-10 min-[64rem]:grid-cols-[minmax(22rem,30%)_minmax(0,1fr)] min-[64rem]:gap-x-16 min-[64rem]:gap-y-8">
      {/* Taller than the screen, it scrolls by itself. The room around it is for the focus ring. */}
      <div className="min-w-0 min-[64rem]:sticky min-[64rem]:top-6 min-[64rem]:-m-1 min-[64rem]:max-h-[calc(100dvh-3rem)] min-[64rem]:overflow-y-auto min-[64rem]:p-1 min-[64rem]:[scrollbar-width:thin]">
        {header}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
