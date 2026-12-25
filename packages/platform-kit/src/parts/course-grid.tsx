import { Children, isValidElement, type ReactNode } from "react";
import { cn } from "#lib/utils";
import { Skeleton, type SkeletonProps } from "#parts/skeleton";

/** A Skeleton of several cards is one child, but each card needs its own cell. */
function cells(child: ReactNode): ReactNode[] {
  if (!isValidElement<SkeletonProps>(child) || child.type !== Skeleton || child.props.shape !== "course-card") return [child];
  return Array.from({ length: child.props.count ?? 1 }, (_, index) => <Skeleton key={`${child.key}-${index}`} shape="course-card" />);
}

/**
 * Course cards: as many across as fit at 17.5rem each, up to six. Under data-view="list" they are rows, one under the
 * other. The rows measure this box to decide how many columns they have.
 *
 * With `fill`, cards that are fewer than the columns share the whole width instead of leaving columns empty. With
 * `oneRow`, for a shelf, they do too, and from three across only one row shows: the cards that don't fit are left out,
 * not cut, and as rows four show. Up to six cards. With `rows`, the cards are rows whatever the reader chose: for a result or two, which as
 * cards would leave most of a wide screen empty.
 */
export function CourseGrid({ oneRow, fill = oneRow, rows, children }: { oneRow?: boolean; fill?: boolean; rows?: boolean; children: ReactNode }) {
  return (
    <div className="@container min-w-0" data-view={rows ? "list" : undefined}>
      <ul
        className={cn(
          "grid gap-x-6 gap-y-8 in-data-[view=list]:grid-cols-1! in-data-[view=list]:gap-0",
          fill ? "grid-cols-[repeat(auto-fit,minmax(min(17.5rem,100%),1fr))]" : "grid-cols-1 @[36.5rem]:grid-cols-2 @[55.5rem]:grid-cols-3 @[74.5rem]:grid-cols-4 @[93.5rem]:grid-cols-5 @[112.5rem]:grid-cols-6",
          oneRow && "in-data-[view=list]:[&>li:nth-child(n+5)]:hidden @max-[112.5rem]:not-in-data-[view=list]:[&>li:nth-child(n+6)]:hidden @max-[93.5rem]:not-in-data-[view=list]:[&>li:nth-child(n+5)]:hidden @min-[55.5rem]:@max-[74.5rem]:not-in-data-[view=list]:[&>li:nth-child(n+4)]:hidden",
        )}
      >
        {Children.toArray(children).flatMap<ReactNode>(cells).map((child, index) => (
          <li key={isValidElement(child) && child.key != null ? child.key : index} className="grid min-w-0">
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
