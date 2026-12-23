import Link from "#lib/link";
import { cn } from "#lib/utils";

export type TopicFilterProps = {
  /** Include the "All" choice. */
  topics: { label: string; href: string; current?: boolean }[];
  label?: string;
};

export function TopicFilter({ topics, label = "Topics" }: TopicFilterProps) {
  return (
    <nav aria-label={label} className="min-w-0 max-w-full">
      <ul className="inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-muted p-[3px]">
        {topics.map((topic) => (
          <li key={topic.href} className="min-w-0">
            <Link
              href={topic.href}
              aria-current={topic.current ? "page" : undefined}
              className={cn(
                "flex min-h-8 items-center pointer-coarse:min-h-11 wrap-anywhere rounded-md px-3 py-1 text-sm leading-tight",
                topic.current ? "bg-selected font-semibold text-foreground shadow-card forced-colors:underline" : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              {topic.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
