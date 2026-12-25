import Link from "#lib/link";
import { cn } from "#lib/utils";
import type { CoverKind } from "#lib/covers";
import { Avatar } from "#parts/avatar";
import { Badge } from "#parts/badge";
import { CourseCover, LessonCount, type CoverPicture } from "#parts/course-cover";

export type { CoverKind, CoverPicture };

/** Who wrote it. With an href the name is a link of its own, to what else they wrote. */
export type CardAuthor = { name: string; image?: string; href?: string };

/** The lesson a search found the course by. `words` are marked in its title. */
export type CardMatch = { number: number; title: string; href: string; words: string[] };

export type CourseCardProps = {
  title: string;
  href: string;
  description?: string;
  topic?: string;
  /** For a card under a heading that names the topic: only a wide row says it then. */
  topicSaid?: boolean;
  level?: "Beginner" | "Intermediate" | "Advanced";
  /** Shown only for a course that isn't published. */
  status?: "Draft" | "Unpublished";
  author?: CardAuthor;
  lessonCount?: number;
  cover?: CoverKind;
  picture?: CoverPicture | null;
  /** The course's number, so covers of one color differ. */
  seed?: number;
  transitionName?: string;
  match?: CardMatch;
  headingLevel?: 2 | 3;
};

/** The first word that is in the title, marked. */
function marked(title: string, words: string[]) {
  const lower = title.toLowerCase();
  for (const word of words) {
    const at = lower.indexOf(word.toLowerCase());
    if (at < 0 || !word) continue;
    return (
      <>
        {title.slice(0, at)}
        <mark className="rounded-[3px] bg-accent px-0.5 text-accent-foreground">{title.slice(at, at + word.length)}</mark>
        {title.slice(at + word.length)}
      </>
    );
  }
  return title;
}

/**
 * A course without a box: its cover, then its words. The whole card is one link, because the title's link stretches over
 * it. The author's name and a matched lesson are links of their own, above it.
 *
 * Under data-view="list" the same card is a row (see ViewSwitch): one line of columns where there is room, and the words
 * beside a small square where there isn't. Long texts are cut off. The course's page has room for them.
 */
export function CourseCard({ title, href, description, topic, topicSaid, level, status, author, lessonCount, cover, picture, seed, transitionName, match, headingLevel = 2 }: CourseCardProps) {
  const Title = `h${headingLevel}` as const;
  const name = author && (
    <>
      <span aria-hidden="true" className="contents in-data-[view=list]:hidden @[38rem]:in-data-[view=list]:contents">
        <Avatar name={author.name} src={author.image} size="sm" decorative />
      </span>
      {/* The box that cuts off a long text is a little higher than its letters, or it also cuts the accent of an "É". */}
      <bdi className="-my-[0.1em] min-w-0 truncate py-[0.1em] font-semibold text-foreground">{author.name}</bdi>
    </>
  );
  const who = "flex min-w-0 items-center gap-2 in-data-[view=list]:order-3 @[38rem]:in-data-[view=list]:order-none @[38rem]:in-data-[view=list]:col-start-5 @[38rem]:in-data-[view=list]:row-start-1 @[62rem]:in-data-[view=list]:col-start-6";
  return (
    <article
      className={cn(
        "group/course relative flex min-w-0 flex-col gap-1 rounded-md has-[h2_a:focus-visible,h3_a:focus-visible]:outline-2 has-[h2_a:focus-visible,h3_a:focus-visible]:outline-offset-4 has-[h2_a:focus-visible,h3_a:focus-visible]:outline-ring",
        "in-data-[view=list]:-mx-2 in-data-[view=list]:grid in-data-[view=list]:grid-cols-[2.75rem_minmax(0,1fr)] in-data-[view=list]:content-start in-data-[view=list]:items-start in-data-[view=list]:gap-x-3 in-data-[view=list]:gap-y-0.5 in-data-[view=list]:px-2 in-data-[view=list]:py-2.5 in-data-[view=list]:hover:bg-muted",
        "@[38rem]:in-data-[view=list]:grid-cols-[2.75rem_minmax(0,1fr)_8rem_6rem_minmax(0,9rem)] @[38rem]:in-data-[view=list]:items-center @[38rem]:in-data-[view=list]:gap-x-4",
        "@[62rem]:in-data-[view=list]:grid-cols-[2.75rem_minmax(0,1.2fr)_minmax(0,1.6fr)_12rem_6rem_minmax(0,10rem)]",
      )}
    >
      <div className="mb-2 overflow-hidden rounded-md transition-transform duration-200 motion-safe:group-hover/course:-translate-y-[3px] in-data-[view=list]:row-span-3 in-data-[view=list]:mb-0 in-data-[view=list]:translate-y-0! in-data-[view=list]:overflow-visible @[38rem]:in-data-[view=list]:row-span-1">
        <CourseCover kind={cover} picture={picture} seed={seed} letter={[...title.trim()][0] ?? "?"} transitionName={transitionName} />
      </div>
      <div className="flex min-w-0 flex-col gap-1 in-data-[view=list]:col-start-2 in-data-[view=list]:gap-0.5">
        <Title className="-my-[0.1em] line-clamp-2 py-[0.1em] text-card-title wrap-anywhere in-data-[view=list]:text-read in-data-[view=list]:font-semibold in-data-[view=list]:tracking-normal">
          <Link href={href} className="scroll-mt-24 outline-none group-hover/course:underline group-hover/course:underline-offset-4 after:absolute after:inset-0 in-data-[view=list]:no-underline!">
            {title}
          </Link>
        </Title>
        {match && (
          <p className="text-meta text-muted-foreground">
            <Link href={match.href} className="relative z-10 inline-block max-w-full rounded-sm py-0.5 underline underline-offset-2 wrap-anywhere pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3">
              Lesson {match.number}: <bdi>{marked(match.title, match.words)}</bdi>
            </Link>
          </p>
        )}
      </div>
      {description && (
        <p className="line-clamp-2 text-ui text-muted-foreground wrap-anywhere in-data-[view=list]:col-start-2 @[38rem]:in-data-[view=list]:hidden @[62rem]:in-data-[view=list]:col-start-3 @[62rem]:in-data-[view=list]:row-start-1 @[62rem]:in-data-[view=list]:line-clamp-1">
          {description}
        </p>
      )}
      <div className="mt-1.5 flex min-w-0 items-center gap-2 text-meta text-muted-foreground in-data-[view=list]:col-start-2 in-data-[view=list]:mt-0 in-data-[view=list]:flex-wrap in-data-[view=list]:gap-x-1 in-data-[view=list]:gap-y-0 @[38rem]:in-data-[view=list]:contents">
        {author &&
          (author.href ? (
            <Link href={author.href} className={cn(who, "relative z-10 scroll-mt-24 rounded-md py-0.5 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3 hover:underline hover:underline-offset-4 in-data-[view=list]:underline in-data-[view=list]:underline-offset-4 @[38rem]:in-data-[view=list]:no-underline")}>
              {name}
            </Link>
          ) : (
            <span className={cn(who, "py-0.5")}>{name}</span>
          ))}
        {(topic || level) && (
          <span className="ml-auto flex max-w-[60%] shrink-0 whitespace-pre in-data-[view=list]:max-w-full in-data-[view=list]:order-1 in-data-[view=list]:ml-0 in-data-[view=list]:after:content-[','] @[38rem]:in-data-[view=list]:order-none @[38rem]:in-data-[view=list]:col-start-3 @[38rem]:in-data-[view=list]:row-start-1 @[38rem]:in-data-[view=list]:after:content-none @[62rem]:in-data-[view=list]:col-start-4">
            {topic && (
              <span className={cn("min-w-0", topicSaid ? "hidden @[38rem]:in-data-[view=list]:flex" : "flex in-data-[view=list]:hidden @[38rem]:in-data-[view=list]:flex")}>
                <bdi className="-my-[0.1em] min-w-0 truncate py-[0.1em]">{topic}</bdi>
                {level && ", "}
              </span>
            )}
            {level && <span className="shrink-0">{level}</span>}
          </span>
        )}
        {lessonCount !== undefined && (
          <span className="contents in-data-[view=list]:order-2 in-data-[view=list]:block in-data-[view=list]:after:content-[','] @[38rem]:in-data-[view=list]:order-none @[38rem]:in-data-[view=list]:col-start-4 @[38rem]:in-data-[view=list]:row-start-1 @[38rem]:in-data-[view=list]:after:content-none @[62rem]:in-data-[view=list]:col-start-5">
            <LessonCount count={lessonCount} kind={cover} picture={picture} seed={seed} />
          </span>
        )}
      </div>
      {status && (
        <div className="in-data-[view=list]:col-start-2">
          <Badge tone={status === "Draft" ? "muted" : "danger"} dot>
            {status}
          </Badge>
        </div>
      )}
    </article>
  );
}
