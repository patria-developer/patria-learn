import { Children, useId, type ReactNode } from "react";
import Link from "#lib/link";
import { cn } from "#lib/utils";

export type MoreCoursesProps = {
  title: string;
  /** The rest of them, such as "All 13 in Backend". */
  all?: { label: string; href: string };
  /** Beside a lesson's text, where the cards stand closer. */
  narrow?: boolean;
  /** Up to four CourseCards. */
  children: ReactNode;
};

/** A few other courses, under what was just read. With room for three in a row, a fourth is left out. */
export function MoreCourses({ title, all, narrow, children }: MoreCoursesProps) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="@container mt-14 min-w-0 print:hidden">
      <div className="mb-4 flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id={heading} className="min-w-0 text-h2 wrap-anywhere">
          {title}
        </h2>
        {all && (
          <Link href={all.href} className="ml-auto rounded-sm py-0.5 font-semibold text-primary underline underline-offset-[3px] wrap-anywhere pointer-coarse:py-3">
            {all.label}
          </Link>
        )}
      </div>
      <ul
        className={cn(
          "grid grid-cols-1 gap-x-6 gap-y-8 @lg:grid-cols-2",
          narrow ? "@xl:grid-cols-3 @xl:[&>li:nth-child(4)]:hidden" : "@3xl:grid-cols-3 @6xl:grid-cols-4 @3xl:@max-6xl:[&>li:nth-child(4)]:hidden",
        )}
      >
        {Children.map(children, (child) => (
          <li className="grid min-w-0">{child}</li>
        ))}
      </ul>
    </section>
  );
}
