"use client";

import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";

/**
 * Fades the old page into the new one when a link leads to another address. It goes once around what changes between
 * pages, in the root layout. The header, the footer and whatever has a `view-transition-name` on both pages move to
 * their new places (the rules are in the style sheet).
 *
 * Only another path counts. A search, a filter, a save or a refresh leaves the address's path as it is, and nothing fades
 * while somebody types. The browser's Back and Forward don't animate: React leaves them alone.
 */
export function PageMovement({ children }: { children: ReactNode }) {
  return (
    <ViewTransition key={usePathname()} default="none" enter="auto" exit="auto">
      {children}
    </ViewTransition>
  );
}
