import Link from "#lib/link";
import { buttonClasses } from "#lib/button-classes";
import { Icon } from "#lib/icons";
import { pageNumbers } from "#lib/page-numbers";
import { cn } from "#lib/utils";

export type PaginationProps = {
  /** Current page, counting from 1. */
  page: number;
  pageCount: number;
  /** The address of a page number. */
  hrefFor: (page: number) => string;
  label?: string;
};

export function Pagination({ page, pageCount, hrefFor, label = "Pages" }: PaginationProps) {
  if (pageCount <= 1) return null;
  const step = (to: number, text: "Previous" | "Next") => {
    const className = buttonClasses({ variant: "ghost", size: "sm" });
    const content = (
      <>
        {text === "Previous" && <Icon name="arrow-left" />}
        {/* The words give way to the arrows on a narrow phone. */}
        <span className="max-sm:sr-only">{text}</span>
        {text === "Next" && <Icon name="arrow-right" />}
      </>
    );
    return to < 1 || to > pageCount ? (
      <span aria-disabled="true" className={className}>
        {content}
      </span>
    ) : (
      <Link href={hrefFor(to)} className={className}>
        {content}
      </Link>
    );
  };
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-1">
        <li>{step(page - 1, "Previous")}</li>
        {pageNumbers(page, pageCount).map((number, index) =>
          number === null ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-muted-foreground">
              …
            </li>
          ) : (
            <li key={number}>
              <Link
                href={hrefFor(number)}
                aria-label={`Page ${number}`}
                aria-current={number === page ? "page" : undefined}
                className={cn(buttonClasses({ variant: "ghost", size: "sm", square: true }), number === page && "border-outline bg-card forced-colors:underline")}
              >
                {number}
              </Link>
            </li>
          ),
        )}
        <li>{step(page + 1, "Next")}</li>
      </ul>
    </nav>
  );
}
