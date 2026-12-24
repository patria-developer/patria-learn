import { Children, isValidElement, type ReactNode } from "react";
import { Skeleton, type SkeletonProps } from "#parts/skeleton";

/** A Skeleton of several cards is one child, but each card needs its own cell. */
function cells(child: ReactNode): ReactNode[] {
  if (!isValidElement<SkeletonProps>(child) || child.type !== Skeleton || child.props.shape !== "course-card") return [child];
  return Array.from({ length: child.props.count ?? 1 }, (_, index) => <Skeleton key={`${child.key}-${index}`} shape="course-card" />);
}

/** Course cards: four across, and fewer when the space they are in is narrower. */
export function CourseGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <ul className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-4">
        {Children.toArray(children).flatMap<ReactNode>(cells).map((child, index) => (
          <li key={isValidElement(child) && child.key != null ? child.key : index} className="grid min-w-0">
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
