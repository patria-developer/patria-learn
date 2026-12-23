import NextLink from "next/link";
import type { ComponentProps } from "react";
import { LinkPending } from "#lib/link-pending";

/** The kit's link. Every part uses it, so a click that takes long always shows that it's being worked on. */
export default function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <LinkPending />
    </NextLink>
  );
}
