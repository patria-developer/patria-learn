import Link from "#lib/link";

export type BreadcrumbItem = { label: string; href?: string };

export type BreadcrumbProps = {
  /** The last item is the current page. */
  items: BreadcrumbItem[];
  label?: string;
};

export function Breadcrumb({ items, label = "Breadcrumb" }: BreadcrumbProps) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={`${index}-${item.label}`} className="flex min-w-0 items-center gap-1.5">
              {index > 0 && <span aria-hidden="true">/</span>}
              {item.href && !current ? (
                <Link href={item.href} className="min-w-0 rounded-sm hover:text-foreground hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={current ? "page" : undefined} className={current ? "min-w-0 font-semibold text-foreground" : "min-w-0"}>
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
