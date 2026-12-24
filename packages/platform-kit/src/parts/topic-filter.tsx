import Link from "#lib/link";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { cn } from "#lib/utils";

export type TopicFilterProps = {
  /** Include the "All" choice. */
  topics: { label: string; href: string; current?: boolean }[];
  label?: string;
};

/**
 * On a phone it is one row to swipe, however many topics there are. It fades out at the side where more follow,
 * but not while a keyboard is in it, because that would hide where the focus is.
 */
export function TopicFilter({ topics, label = "Topics" }: TopicFilterProps) {
  return (
    <nav aria-label={label} className="min-w-0 max-w-full">
      <ScrollToCurrent className="[scrollbar-width:thin] max-sm:overflow-x-auto max-sm:rounded-lg data-more:not-has-[:focus-visible]:mask-r-from-[calc(100%-56px)]">
        <ul className="inline-flex gap-0.5 rounded-lg bg-muted p-[3px] align-top sm:max-w-full sm:flex-wrap">
          {topics.map((topic) => (
            <li key={topic.href} className="min-w-0 max-sm:shrink-0">
              <Link
                href={topic.href}
                aria-current={topic.current ? "page" : undefined}
                className={cn(
                  "flex min-h-8 items-center pointer-coarse:min-h-11 rounded-md px-3 py-1 text-sm leading-tight -outline-offset-2 max-sm:whitespace-nowrap sm:wrap-anywhere",
                  topic.current ? "bg-selected font-semibold text-foreground shadow-card forced-colors:underline" : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                {topic.label}
              </Link>
            </li>
          ))}
        </ul>
      </ScrollToCurrent>
    </nav>
  );
}
