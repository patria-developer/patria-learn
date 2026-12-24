import type { Choice } from "#lib/choice";
import Link from "#lib/link";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { cn } from "#lib/utils";

export type FilterListProps = {
  /** What is being chosen, such as "Topics". */
  label: string;
  /** Include the "All" choice. */
  choices: Choice[];
};

/** Choices below each other, for the side of a FilterLayout. A long list gives way to the ones beside it and scrolls by itself. */
export function FilterList({ label, choices }: FilterListProps) {
  return (
    <nav aria-label={label} className={cn("flex min-w-0 flex-col gap-1", choices.length > 5 ? "min-h-24 shrink" : "shrink-0")}>
      <p aria-hidden="true" className="px-2 text-[0.78125rem] font-semibold text-muted-foreground">
        {label}
      </p>
      <ScrollToCurrent className="-mx-1 min-h-0 overflow-y-auto px-1 py-0.5 [scrollbar-width:thin]">
        <ul>
          {choices.map((choice) => (
            <li key={choice.href}>
              <Link
                href={choice.href}
                aria-current={choice.current ? "page" : undefined}
                className={cn(
                  "flex items-baseline justify-between gap-3 rounded-md px-2 py-[5px] text-[0.90625rem] leading-snug -outline-offset-2 pointer-coarse:py-3",
                  choice.current ? "bg-accent font-semibold text-accent-foreground forced-colors:underline" : "hover:bg-accent/50",
                )}
              >
                <span className="min-w-0 wrap-anywhere">{choice.label}</span>
                {choice.count !== undefined && <span className={cn("shrink-0 text-[0.78125rem] tabular-nums", !choice.current && "text-muted-foreground")}>{choice.count}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </ScrollToCurrent>
    </nav>
  );
}
