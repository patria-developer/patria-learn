import { Children, isValidElement, type ReactNode } from "react";

/** Course cards: three across, two or one when the space they are in is narrower. */
export function CourseGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <ul className="grid grid-cols-1 gap-4 @lg:grid-cols-2 @3xl:grid-cols-3">
        {Children.toArray(children).map((child, index) => (
          <li key={isValidElement(child) && child.key != null ? child.key : index} className="grid min-w-0">
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
