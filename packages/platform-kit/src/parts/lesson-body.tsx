import type { ReactNode } from "react";

/** The text of a lesson: a readable line length, with space between blocks. */
export function LessonBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex max-w-[62ch] min-w-0 flex-col gap-3.5 leading-relaxed [&_:is(h2,h3):not(:first-child)]:mt-3">
      {children}
    </div>
  );
}

export type BulletListProps = { items: ReactNode[]; numbered?: boolean };

export function BulletList({ items, numbered }: BulletListProps) {
  const Tag = numbered ? "ol" : "ul";
  return (
    <Tag className={numbered ? "list-decimal pl-5" : "list-disc pl-5"}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </Tag>
  );
}
