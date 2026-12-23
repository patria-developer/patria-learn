import Link from "#lib/link";
import type { ReactNode } from "react";
import { linkClasses } from "#lib/lesson-classes";

export type TextLinkProps = { href: string; rel?: string; children: ReactNode };

export function TextLink({ href, rel, children }: TextLinkProps) {
  return (
    <Link href={href} rel={rel} className={linkClasses}>
      {children}
    </Link>
  );
}
