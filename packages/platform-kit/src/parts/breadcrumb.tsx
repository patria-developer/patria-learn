import Link from "#lib/link";
import { cn } from "#lib/utils";

export type BreadcrumbItem = { label: string; href?: string };

export type BreadcrumbProps = {
  /** The last item is the current page. */
  items: BreadcrumbItem[];
  /** None of the items is the current page: they only lead back to what it is in. */
  parents?: boolean;
  /** Stays on one line: the last item gives way and ends in "…". */
  oneLine?: boolean;
  label?: string;
};

export function Breadcrumb({ items, parents, oneLine, label = "Breadcrumb" }: BreadcrumbProps) {
  return (
    <nav aria-label={label}>
      <ol className={cn("flex items-center gap-1.5 text-meta text-muted-foreground", !oneLine && "flex-wrap")}>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          const current = last && !parents;
          return (
            <li key={`${index}-${item.label}`} className={cn("flex max-w-full min-w-0 items-center gap-1.5", oneLine && !last && "shrink-0")}>
              {index > 0 && <span aria-hidden="true">/</span>}
              {item.href && !current ? (
                <Link href={item.href} className={cn("min-w-0 rounded-sm py-0.5 underline underline-offset-[3px] hover:text-foreground max-sm:truncate pointer-coarse:py-3", oneLine && "truncate focus-visible:-outline-offset-2")}>
                  {item.label}
                </Link>
              ) : (
                <span aria-current={current ? "page" : undefined} className={cn("min-w-0 max-sm:truncate", current && "font-semibold text-foreground")}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
