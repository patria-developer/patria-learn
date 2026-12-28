import type { ReactNode } from "react";
import Link from "#lib/link";
import { cn } from "#lib/utils";
import { Avatar } from "#parts/avatar";
import { MentorState } from "#parts/mentor-state";

export type MentorHeaderProps = {
  name: string;
  /** What they say about themselves in one line. */
  headline?: string;
  /** More about them, in their own words. Its line breaks stay. */
  about?: string;
  /** What they can help with. Without `href` a topic is only named. */
  topics?: { name: string; href?: string }[];
  /** The languages a session can be in. */
  languages?: string[];
  /** In words, such as "Jakarta (UTC+7)". */
  timeZone?: string;
  /** Whether they take new sessions. */
  open: boolean;
  /** What to do, usually a button "Book a session". Leave it out while they are closed. */
  action?: ReactNode;
};

/** Who a mentor is and what to do next, above or beside their courses. It draws the page's h1, and goes into a CourseLayout. */
export function MentorHeader({ name, headline, about, topics = [], languages = [], timeZone, open, action }: MentorHeaderProps) {
  const said = (parts: ReactNode[]) => parts.flatMap((part, at) => (at ? [", ", part] : [part]));
  const facts: [string, ReactNode][] = [];
  if (topics.length) {
    const named = topics.map((topic) =>
      topic.href ? (
        <Link key={topic.name} href={topic.href} className="rounded-sm py-0.5 underline underline-offset-[3px] hover:text-foreground">
          <bdi>{topic.name}</bdi>
        </Link>
      ) : (
        <bdi key={topic.name}>{topic.name}</bdi>
      ),
    );
    facts.push(["Topics", said(named)]);
  }
  if (languages.length) facts.push(["Languages", said(languages.map((language) => <bdi key={language}>{language}</bdi>))]);
  if (timeZone) facts.push(["Time zone", timeZone]);

  return (
    <div className="flex max-w-[40rem] min-w-0 flex-col items-start gap-3 min-[64rem]:gap-3.5">
      <Avatar name={name} size="xl" decorative />
      {/* A very long name steps down a size, as a course's title does. */}
      <h1 className={cn("max-w-full self-stretch wrap-anywhere", [...name].length > 70 ? "text-h2" : "text-title")}>{name}</h1>
      {headline && <p className="self-stretch text-read text-muted-foreground wrap-anywhere">{headline}</p>}
      <MentorState open={open} />
      {action && <div className="mt-2 flex w-full min-w-0 flex-col items-start">{action}</div>}
      {about && <p className="mt-2 self-stretch whitespace-pre-line wrap-anywhere">{about}</p>}
      {facts.length > 0 && (
        <dl className="mt-2 grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 self-stretch">
          {facts.map(([what, value]) => (
            <div key={what} className="contents">
              <dt className="font-semibold">{what}</dt>
              <dd className="min-w-0 text-muted-foreground wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
