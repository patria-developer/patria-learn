import { courseByline } from "#lib/course-byline";
import type { PlacedPicture } from "#lib/cover-placing";
import type { CoverKind } from "#lib/covers";
import { cn } from "#lib/utils";
import { Avatar } from "#parts/avatar";
import { CourseCover } from "#parts/course-cover";
import { CoverMark } from "#parts/cover-mark";

export type CourseSketchProps = {
  title: string;
  /** The title is only a stand-in, such as "Your course". */
  faint?: boolean;
  description?: string;
  author: string;
  lessonCount?: number;
  cover?: CoverKind;
  picture?: PlacedPicture;
  headingLevel?: 2 | 3;
};

/** How a course's card will look, while it is being made. Not a link, and not in any list. */
export function CourseSketch({ title, faint, description, author, lessonCount, cover, picture, headingLevel = 3 }: CourseSketchProps) {
  const Title = `h${headingLevel}` as const;
  return (
    <article className="flex w-full max-w-[19rem] min-w-0 flex-col overflow-hidden rounded-leaf border bg-card text-card-foreground">
      <CourseCover kind={cover} picture={picture} />
      <div className="flex min-w-0 flex-col gap-1.5 px-4 pt-3.5 pb-4">
        <Title className={cn("-my-[0.1em] line-clamp-2 py-[0.1em] text-card-title", faint && "text-muted-foreground")}>{title}</Title>
        {description && <p className="line-clamp-3 text-ui text-muted-foreground">{description}</p>}
        <div className="flex min-w-0 items-center gap-2 pt-1.5 text-meta leading-snug text-muted-foreground">
          <Avatar name={author} size="sm" decorative />
          <span className="flex min-w-0 whitespace-pre [&>bdi]:-my-[0.1em] [&>bdi]:truncate [&>bdi]:py-[0.1em]">{courseByline(author, lessonCount)}</span>
        </div>
      </div>
    </article>
  );
}

export type CourseSketchRowProps = { title: string; /** Such as "Beginner, 3 lessons, Rina". */ line: string; cover?: CoverKind; picture?: PlacedPicture };

/** How it will look in a list, and on a phone. */
export function CourseSketchRow({ title, line, cover, picture }: CourseSketchRowProps) {
  return (
    <div className="flex w-full max-w-[24rem] min-w-0 items-center gap-4 py-1">
      <CoverMark title={title} cover={cover} picture={picture} />
      <div className="min-w-0">
        <p className="-my-[0.1em] line-clamp-2 py-[0.1em] text-read leading-snug font-semibold wrap-anywhere">{title}</p>
        <p className="text-meta text-muted-foreground">{line}</p>
      </div>
    </div>
  );
}
