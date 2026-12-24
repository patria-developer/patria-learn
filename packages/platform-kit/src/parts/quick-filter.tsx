import type { Choice } from "#lib/choice";
import Link from "#lib/link";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { cn } from "#lib/utils";

export type QuickFilterProps = {
  /** Include the "All" choice. */
  choices: Choice[];
  /** What is being chosen, such as "Topics". */
  label: string;
};

/**
 * Choices next to each other, each one a link. On a phone it is one row to swipe, however many there are. It fades out
 * at the side where more follow, but not while a keyboard is in it, because that would hide where the focus is.
 */
export function QuickFilter({ choices, label }: QuickFilterProps) {
  return (
    <nav aria-label={label} className="min-w-0 max-w-full">
      <ScrollToCurrent className="[scrollbar-width:thin] max-sm:overflow-x-auto max-sm:rounded-lg data-more:not-has-[:focus-visible]:mask-r-from-[calc(100%-56px)]">
        <ul className="inline-flex gap-0.5 rounded-lg bg-muted p-[3px] align-top sm:max-w-full sm:flex-wrap">
          {choices.map((choice) => (
            <li key={choice.href} className="min-w-0 max-sm:shrink-0">
              <Link
                href={choice.href}
                aria-current={choice.current ? "page" : undefined}
                className={cn(
                  "flex min-h-8 items-center pointer-coarse:min-h-11 rounded-md px-3 max-sm:px-[7px] py-1 text-sm leading-tight -outline-offset-2 max-sm:whitespace-nowrap sm:wrap-anywhere",
                  choice.current ? "bg-selected font-semibold text-foreground shadow-card forced-colors:underline" : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {choice.label}
                {choice.count !== undefined && <span className="ml-1.5 text-[0.78125rem] font-normal tabular-nums">{choice.count}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </ScrollToCurrent>
    </nav>
  );
}
