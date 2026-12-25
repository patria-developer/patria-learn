import type { ReactNode } from "react";
import { bulletListClasses, lessonBodyClasses, listClasses, numberedListClasses } from "#lib/lesson-classes";
import { cn } from "#lib/utils";

export type LessonBodyProps = {
  /** For a lesson written right to left: all of it runs that way, also a paragraph that starts with "Git". */
  rtl?: boolean;
  children: ReactNode;
};

/** The text of a lesson: a readable line length, with space between blocks. Code may be a little wider than the text. */
export function LessonBody({ rtl, children }: LessonBodyProps) {
  return (
    <div
      dir={rtl ? "rtl" : undefined}
      className={cn(
        lessonBodyClasses,
        "max-w-[42.5rem] [&>*:not([data-wide])]:max-w-[34.5rem] [&>[data-wide]]:w-fit [&>[data-wide]]:min-w-[min(100%,34.5rem)]",
        rtl && "[&_:is(p,h2,h3,li)]:[unicode-bidi:isolate]",
      )}
    >
      {children}
    </div>
  );
}

export type BulletListProps = {
  /** An item may hold several blocks: paragraphs, a list, code. */
  items: ReactNode[];
  numbered?: boolean;
  /** The first number of a numbered list. */
  start?: number;
};

export function BulletList({ items, numbered, start }: BulletListProps) {
  const Tag = numbered ? "ol" : "ul";
  return (
    // dir="auto" and not only the CSS rule, so the bullets change sides together with the words.
    <Tag dir="auto" start={numbered ? start : undefined} className={cn(listClasses, numbered ? numberedListClasses : bulletListClasses)}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </Tag>
  );
}
