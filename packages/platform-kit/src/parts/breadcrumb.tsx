import Link from "#lib/link";
import { cn } from "#lib/utils";

export type BreadcrumbItem = { label: string; href?: string };

export type BreadcrumbProps = {
  /** The last item is the current page. */
  items: BreadcrumbItem[];
  label?: string;
};

export function Breadcrumb({ items, label = "Breadcrumb" }: BreadcrumbProps) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center gap-1.5 text-meta text-muted-foreground">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={`${index}-${item.label}`} className="flex max-w-full min-w-0 items-center gap-1.5">
              {index > 0 && <span aria-hidden="true">/</span>}
              {item.href && !current ? (
                <Link href={item.href} className="min-w-0 rounded-sm hover:text-foreground hover:underline max-sm:truncate">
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
