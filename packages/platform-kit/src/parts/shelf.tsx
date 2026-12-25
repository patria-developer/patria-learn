import type { ReactNode } from "react";
import Link from "#lib/link";
import { ButtonLink } from "#parts/button";

/**
 * Shelves side by side where they are short, and each as wide as its row lets it be, so a row of the window is never
 * half empty: with many topics short shelves share a row, with few a shelf has the row to itself and shows more of its
 * courses. In rows, each shelf has the whole width.
 */
export function Shelves({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-wrap gap-x-6">{children}</div>;
}

export type ShelfProps = {
  title: string;
  /** How many courses it stands for, such as "4 courses". */
  count?: string;
  /** Where all of them are, when the shelf shows only some. */
  all?: { label: string; href: string };
  /** How many cards it holds, which is how much room it asks for. Give the cards in a `CourseGrid` with `oneRow`. */
  cards: number;
  /** Whether `all` leads to more than the cards given. Without it, the link shows only where a card is left out for room. */
  more?: boolean;
  children: ReactNode;
};

// The room a shelf asks for is its cards at their smallest, up to four. It grows with its neighbors to fill the row, but
// a card never gets wider than 30rem: a shelf of one course doesn't become a poster. One with more than four has no end.
const rooms = [
  "",
  "grow basis-[17.5rem] max-w-[30rem]",
  "grow-2 basis-[36.5rem] max-w-[61.5rem]",
  "grow-3 basis-[55.5rem] max-w-[93rem]",
  "grow-4 basis-[74.5rem] max-w-[124.5rem]",
  "grow-6 basis-[74.5rem]",
  "grow-6 basis-[74.5rem]",
];
// Where the link to all of them is needed although every card was given: where the row leaves one out (see CourseGrid).
const leftOut = ["hidden", "hidden", "hidden", "hidden", "hidden @[55.5rem]:block @[74.5rem]:hidden", "@[93.5rem]:hidden", "@[112.5rem]:hidden"];

export function Shelf({ title, count, all, cards, more = true, children }: ShelfProps) {
  const room = Math.min(Math.max(cards, 1), 6);
  return (
    <section className={`@container flex min-w-0 flex-col gap-4 pt-6 sm:pt-4 in-data-[view=list]:max-w-none! in-data-[view=list]:basis-full! ${rooms[room]}`}>
      <div className="flex min-h-9 min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1 pointer-coarse:min-h-12">
        <h2 className="min-w-0 text-h2 wrap-anywhere">{title}</h2>
        {count && <p className="text-meta text-muted-foreground">{count}</p>}
        {all && (
          <Link href={all.href} className={`ml-auto scroll-mt-24 rounded-sm py-0.5 font-semibold text-primary underline underline-offset-4 pointer-coarse:py-3 ${more ? "" : `${room > 4 ? "in-data-[view=list]:block!" : "in-data-[view=list]:hidden!"} ${leftOut[room]}`}`}>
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
