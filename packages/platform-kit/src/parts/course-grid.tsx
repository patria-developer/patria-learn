import { Children, isValidElement, type ReactNode } from "react";
import { Skeleton, type SkeletonProps } from "#parts/skeleton";

/** A Skeleton of several cards is one child, but each card needs its own cell. */
function cells(child: ReactNode): ReactNode[] {
  if (!isValidElement<SkeletonProps>(child) || child.type !== Skeleton || child.props.shape !== "course-card") return [child];
  return Array.from({ length: child.props.count ?? 1 }, (_, index) => <Skeleton key={`${child.key}-${index}`} shape="course-card" />);
}

/**
 * Course cards: as many across as fit at 17.5rem each, up to six. Under data-view="list" they are rows, one under the
 * other. The rows measure this box to decide how many columns they have.
 */
export function CourseGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <ul className="grid grid-cols-1 gap-x-6 gap-y-8 @[36.5rem]:grid-cols-2 @[55.5rem]:grid-cols-3 @[74.5rem]:grid-cols-4 @[93.5rem]:grid-cols-5 @[112.5rem]:grid-cols-6 in-data-[view=list]:grid-cols-1! in-data-[view=list]:gap-0">
        {Children.toArray(children).flatMap<ReactNode>(cells).map((child, index) => (
          <li key={isValidElement(child) && child.key != null ? child.key : index} className="grid min-w-0">
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
