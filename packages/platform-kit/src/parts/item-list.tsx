import Link from "#lib/link";
import type { ReactNode } from "react";

export type ListItem = {
  id: string | number;
  title: string;
  /** Where the title leads. Without it the title is only text. */
  href?: string;
  /** Badges next to the title, such as the state. */
  badges?: ReactNode;
  /** A short line under the title: who and when. */
  meta?: string;
  /** Buttons or links at the right end. Without room for them there they come below. */
  actions?: ReactNode;
};

export type ItemListProps = {
  /** What the list holds. Read out by screen readers. */
  label: string;
  items: ListItem[];
  /** The heading level of each title, under the heading of what holds the list. */
  headingLevel?: 2 | 3;
};

/** A list of things with a name, a few facts and what can be done with each: courses of a member, topics of an admin. */
export function ItemList({ label, items, headingLevel = 3 }: ItemListProps) {
  const Title = `h${headingLevel}` as const;
  return (
    <ul aria-label={label} className="@container flex min-w-0 flex-col divide-y rounded-lg border bg-card text-card-foreground">
      {items.map((item) => (
        <li key={item.id} className="flex min-w-0 flex-col gap-3 px-4 py-3.5 @md:flex-row @md:items-center @md:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              <Title className="min-w-0 text-[1rem] leading-snug wrap-anywhere">
                {item.href ? (
                  <Link href={item.href} className="rounded-sm underline decoration-outline underline-offset-4 hover:decoration-primary hover:decoration-2">
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </Title>
              {item.badges}
            </div>
            {item.meta && <p className="text-sm text-muted-foreground wrap-anywhere">{item.meta}</p>}
          </div>
          {item.actions && (
            <div role="group" aria-label={item.title} className="flex min-w-0 shrink-0 flex-col gap-1.5 @md:max-w-[50%] @md:items-end">
              <div className="flex flex-wrap items-center gap-2">{item.actions}</div>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
