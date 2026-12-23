import type { ReactNode } from "react";

export type HeadingSize = "xl" | "lg" | "md" | "sm";

export type HeadingProps = {
  level: 1 | 2 | 3 | 4;
  /** How big it looks. Defaults to match the level. */
  size?: HeadingSize;
  id?: string;
  children: ReactNode;
};

const sizes: Record<HeadingSize, string> = { xl: "text-[32px]", lg: "text-2xl", md: "text-xl", sm: "text-[17px]" };
const byLevel = { 1: "xl", 2: "lg", 3: "md", 4: "sm" } as const;

export function Heading({ level, size, id, children }: HeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <Tag id={id} className={sizes[size ?? byLevel[level]]}>
      {children}
    </Tag>
  );
}
