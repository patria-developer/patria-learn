import Link from "#lib/link";
import { Avatar } from "#parts/avatar";
import { Badge } from "#parts/badge";
import { MentorState } from "#parts/mentor-state";

export type MentorCardProps = {
  name: string;
  href: string;
  /** What they say about themselves in one line. */
  headline?: string;
  /** What they can help with. */
  topics?: string[];
  /** Whether they take new sessions. */
  open: boolean;
  /** Their published courses. None isn't said: a mentor needs no course. */
  courseCount?: number;
  headingLevel?: 2 | 3;
};

/**
 * A mentor in a list. The whole card is one link, because the name's link stretches over it. A long name, headline or
 * topic is cut off; the mentor's page has room for them. It shows the letters of the name and takes no picture: the one
 * from Google is only for the member themselves.
 */
export function MentorCard({ name, href, headline, topics = [], open, courseCount = 0, headingLevel = 2 }: MentorCardProps) {
  const Title = `h${headingLevel}` as const;
  return (
    <article className="group/mentor relative flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-5 text-card-foreground hover:border-outline has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar name={name} size="xl" decorative />
        {/* The box that cuts off a long text is a little higher than its letters, or it also cuts the accent of an "É". */}
        <Title className="-my-[0.1em] line-clamp-2 min-w-0 py-[0.1em] text-card-title wrap-anywhere">
          <Link href={href} className="scroll-mt-24 outline-none group-hover/mentor:underline group-hover/mentor:underline-offset-4 after:absolute after:inset-0">
            {name}
          </Link>
        </Title>
      </div>
      {headline && <p className="line-clamp-2 text-ui text-muted-foreground wrap-anywhere">{headline}</p>}
      {topics.length > 0 && (
        <ul aria-label="Topics" className="flex min-w-0 flex-wrap gap-1.5">
          {topics.map((topic) => (
            <li key={topic} className="flex min-w-0">
              <Badge>{topic}</Badge>
            </li>
          ))}
        </ul>
      )}
      {/* At the bottom, so in a row of cards these lines stand level. */}
      <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5 pt-1">
        <MentorState open={open} />
        {courseCount > 0 && <span className="text-meta text-muted-foreground">{courseCount === 1 ? "1 course" : `${courseCount} courses`}</span>}
      </div>
    </article>
  );
}
