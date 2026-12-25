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
 * Choices as words next to each other, each one a link, the chosen one on a tinted leaf. On a phone it is one row to
 * swipe, however many there are. It fades out at the side where more follow, but not while a keyboard is in it, because
 * that would hide where the focus is.
 */
export function QuickFilter({ choices, label }: QuickFilterProps) {
  return (
    <nav aria-label={label} className="min-w-0 max-w-full">
      <ScrollToCurrent className="[scrollbar-width:thin] max-sm:overflow-x-auto data-more:not-has-[:focus-visible]:mask-r-from-[calc(100%-56px)]">
        <ul className="inline-flex gap-1 p-[3px] align-top sm:max-w-full sm:flex-wrap">
          {choices.map((choice) => (
            <li key={choice.href} className="min-w-0 max-sm:shrink-0">
              <Link
                href={choice.href}
                aria-current={choice.current ? "page" : undefined}
                className={cn(
                  "flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1 text-ui leading-tight font-semibold -outline-offset-2 pointer-coarse:min-h-11 max-sm:px-2 max-sm:whitespace-nowrap sm:wrap-anywhere lg:max-[90rem]:px-2",
                  choice.current ? "rounded-leaf bg-selected text-accent-foreground forced-colors:underline" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {choice.label}
                {choice.count !== undefined && <span className="text-meta font-normal tabular-nums">{choice.count}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </ScrollToCurrent>
    </nav>
  );
}
