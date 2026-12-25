import type { ReactNode } from "react";
import Link from "#lib/link";
import { ButtonLink } from "#parts/button";

/**
 * Shelves side by side where they are short, so a row of the window is never half empty: a column for each card that
 * fits, and a later short shelf fills a gap. In rows, each shelf has the whole width.
 */
export function Shelves({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <div className="grid grid-flow-row-dense grid-cols-1 gap-x-6 @[36.5rem]:grid-cols-2 @[55.5rem]:grid-cols-3 @[74.5rem]:grid-cols-4 @[93.5rem]:grid-cols-5 @[112.5rem]:grid-cols-6">{children}</div>
    </div>
  );
}

export type ShelfProps = {
  title: string;
  /** How many courses it stands for, such as "4 courses". */
  count?: string;
  /** Where all of them are, when the shelf shows only some. */
  all?: { label: string; href: string };
  /** How many cards it holds, which is how many columns it takes. */
  cards: number;
  children: ReactNode;
};

const spans = ["", "", "@[36.5rem]:col-span-2", "@[36.5rem]:col-span-2 @[55.5rem]:col-span-3", "@[36.5rem]:col-span-2 @[55.5rem]:col-span-3 @[74.5rem]:col-span-4"];

export function Shelf({ title, count, all, cards, children }: ShelfProps) {
  return (
    <section className={`flex min-w-0 flex-col gap-4 pt-6 sm:pt-4 in-data-[view=list]:col-span-full! ${spans[Math.min(cards, 4)]}`}>
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="min-w-0 text-h2 wrap-anywhere">{title}</h2>
        {count && <p className="text-meta text-muted-foreground">{count}</p>}
        {all && (
          <Link href={all.href} className="ml-auto scroll-mt-24 rounded-sm py-0.5 font-semibold text-primary underline underline-offset-4 pointer-coarse:py-3">
            {all.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export type InviteProps = { message: string; action: { label: string; href: string } };

/** An empty shelf keeps its place, and asks for its first course. */
export function Invite({ message, action }: InviteProps) {
  return (
    <div className="flex min-h-[9.5rem] flex-col items-start gap-4 rounded-leaf-cover bg-muted p-5 text-muted-foreground">
      <p className="wrap-anywhere">{message}</p>
      <ButtonLink href={action.href}>{action.label}</ButtonLink>
    </div>
  );
}
