import Link from "#lib/link";
import type { ReactNode } from "react";

export type TextLinkProps = { href: string; rel?: string; children: ReactNode };

export function TextLink({ href, rel, children }: TextLinkProps) {
  return (
    <Link href={href} rel={rel} className="rounded-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2">
      {children}
    </Link>
  );
}
