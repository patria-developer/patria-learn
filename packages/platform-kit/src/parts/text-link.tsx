import Link from "#lib/link";
import type { ReactNode } from "react";
import { linkClasses } from "#lib/lesson-classes";

export type TextLinkProps = {
  href: string;
  rel?: string;
  /** For a link that stands by itself, not in a sentence: a finger gets the room it needs. */
  alone?: boolean;
  children: ReactNode;
};

export function TextLink({ href, rel, alone, children }: TextLinkProps) {
  return (
    <Link href={href} rel={rel} className={alone ? `${linkClasses} inline-block pointer-coarse:py-3` : linkClasses}>
      {children}
    </Link>
  );
}
