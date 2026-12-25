import { useId } from "react";
import { buttonClasses } from "#lib/button-classes";
import { Icon } from "#lib/icons";
import Link from "#lib/link";
import { cn } from "#lib/utils";

type To = { title: string; href: string };

export type LessonNavProps = {
  previous?: To;
  next?: To;
  /** For a page that has another main button. */
  quiet?: boolean;
  label?: string;
};

/* A button that says one short word: its whole name, with the lesson's title, is read out. */
const back = ({ title, href }: To) => (
  <Link href={href} rel="prev" aria-label={`Previous: ${title}`} className={buttonClasses({ size: "lg" })}>
    <Icon name="arrow-left" />
    Previous
  </Link>
);

/** The way on at the end of a lesson. */
export function LessonNav({ previous, next, quiet, label = "Previous and next lesson" }: LessonNavProps) {
  return (
    <nav aria-label={label} className="flex min-w-0 flex-wrap items-stretch gap-3 border-t pt-6 print:hidden">
      {previous && back(previous)}
      {next && (
        <Link
          href={next.href}
          rel="next"
          aria-label={`Next: ${next.title}`}
          className={cn(buttonClasses({ variant: quiet ? "outline" : "primary", size: "lg" }), "ml-auto min-w-0 gap-3 px-5 py-2.5 text-start")}
        >
          <span className="flex min-w-0 flex-col">
            <span className="text-meta font-normal">Next</span>{" "}
            <span className="font-extrabold wrap-anywhere">
              <bdi>{next.title}</bdi>
            </span>
          </span>
          <Icon name="arrow-right" />
        </Link>
      )}
    </nav>
  );
}

export type CourseEndProps = {
  courseTitle: string;
  courseHref: string;
  catalogHref: string;
  previous?: To;
  label?: string;
};

/** Where the last lesson ends: the course is finished, and there are ways on. */
export function CourseEnd({ courseTitle, courseHref, catalogHref, previous, label = "Previous and next lesson" }: CourseEndProps) {
  const heading = useId();
  const other = cn(buttonClasses({ size: "lg" }), "border-current bg-transparent text-accent-foreground hover:bg-accent-foreground/10");
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-leaf-front bg-accent px-7 pt-6 pb-7 text-accent-foreground print:hidden">
      <h2 id={heading} className="min-w-0 text-h2 wrap-anywhere">
        You finished <bdi>{courseTitle}</bdi>
      </h2>
      <nav aria-label={label} className="flex min-w-0 flex-wrap gap-3">
        <Link href={catalogHref} className={buttonClasses({ variant: "primary", size: "lg" })}>
          Browse the catalog
        </Link>
        <Link href={courseHref} className={other}>
          The course page
        </Link>
        {previous && (
          <Link href={previous.href} rel="prev" aria-label={`Previous: ${previous.title}`} className={other}>
            <Icon name="arrow-left" />
            Previous
          </Link>
        )}
      </nav>
    </div>
  );
}
