import Link from "#lib/link";
import type { ReactNode } from "react";
import type { CoverKind } from "#lib/covers";
import type { PlacedPicture } from "#lib/cover-placing";
import { CourseState, type CourseStateKind } from "#parts/course-state";
import { CoverMark } from "#parts/cover-mark";

export type MyCourseRow = {
  id: string | number;
  title: string;
  href: string;
  state: CourseStateKind;
  /** Such as "Changed 3 hours ago". */
  changed: string;
  cover?: CoverKind;
  picture?: PlacedPicture;
  /** A second way to go, such as a link to what readers see. */
  see?: ReactNode;
  /** A name the course also has on the page the row leads to, so that it moves there. */
  moving?: string;
};

export type MyCourseRowsProps = {
  /** What the list holds. Read out by screen readers. */
  label: string;
  items: MyCourseRow[];
  headingLevel?: 2 | 3;
};

/** An author's courses, one row each. The whole row opens the course. With little room the state and the date go under the title. */
export function MyCourseRows({ label, items, headingLevel = 2 }: MyCourseRowsProps) {
  const Title = `h${headingLevel}` as const;
  return (
    <ul aria-label={label} className="@container flex min-w-0 flex-col">
      {items.map((item) => (
        <li
          key={item.id}
          style={item.moving ? { viewTransitionName: item.moving } : undefined}
          className="relative -mx-2 grid min-w-0 grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 rounded-lg px-2 py-2.5 hover:bg-muted has-[a[data-row]:focus-visible]:outline-2 has-[a[data-row]:focus-visible]:outline-offset-2 has-[a[data-row]:focus-visible]:outline-ring @min-[52rem]:grid-cols-[2.75rem_minmax(0,1fr)_10rem_13rem_11rem]"
        >
          <CoverMark title={item.title} cover={item.cover} picture={item.picture} />
          <Title className="min-w-0 text-read leading-snug font-semibold tracking-normal wrap-anywhere">
            <Link href={item.href} data-row="" className="outline-none after:absolute after:inset-0">
              {item.title}
            </Link>
          </Title>
          {/* One group under the title with little room, and three columns of the row with more. */}
          <div className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 @min-[52rem]:contents">
            <span>
              <CourseState state={item.state} />
            </span>
            <span className="text-meta text-muted-foreground">{item.changed}</span>
            {item.see ? <span className="relative z-10 justify-self-start text-meta font-semibold">{item.see}</span> : <span className="hidden @min-[52rem]:block" />}
          </div>
        </li>
      ))}
    </ul>
  );
}
