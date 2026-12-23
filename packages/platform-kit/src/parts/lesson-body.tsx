import type { ReactNode } from "react";
import { bulletListClasses, lessonBodyClasses, listClasses, numberedListClasses } from "#lib/lesson-classes";
import { cn } from "#lib/utils";

/** The text of a lesson: a readable line length, with space between blocks. */
export function LessonBody({ children }: { children: ReactNode }) {
  return (
    <div className={lessonBodyClasses}>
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
