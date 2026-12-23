import type { ReactNode } from "react";
import { cn } from "#lib/utils";

/** The text of a lesson: a readable line length, with space between blocks. */
export function LessonBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex max-w-[62ch] min-w-0 flex-col gap-3.5 leading-relaxed [&_:is(h2,h3):not(:first-child)]:mt-3">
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
    <Tag dir="auto" start={numbered ? start : undefined} className={cn("min-w-0 space-y-1.5 [&>li>*+*]:mt-1.5", numbered ? "list-decimal ps-7" : "list-disc ps-5")}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </Tag>
  );
}
