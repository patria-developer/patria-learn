import type { ReactNode } from "react";
import { headingSizes } from "#lib/lesson-classes";

export type HeadingSize = "xl" | "lg" | "md" | "sm";

export type HeadingProps = {
  level: 1 | 2 | 3 | 4;
  /** How big it looks. Defaults to match the level. */
  size?: HeadingSize;
  id?: string;
  children: ReactNode;
};

const byLevel = { 1: "xl", 2: "lg", 3: "md", 4: "sm" } as const;

export function Heading({ level, size, id, children }: HeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <Tag id={id} className={headingSizes[size ?? byLevel[level]]}>
      {children}
    </Tag>
  );
}
