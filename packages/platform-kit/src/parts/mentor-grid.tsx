import { Children, isValidElement, type ReactNode } from "react";

/** Mentor cards: as many across as fit at 17.5rem each, up to six. The cards of one row are equally tall. */
export function MentorGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container min-w-0">
      <ul className="grid grid-cols-1 gap-6 @[36.5rem]:grid-cols-2 @[55.5rem]:grid-cols-3 @[74.5rem]:grid-cols-4 @[93.5rem]:grid-cols-5 @[112.5rem]:grid-cols-6">
        {Children.toArray(children).map((child, index) => (
          <li key={isValidElement(child) && child.key != null ? child.key : index} className="grid min-w-0">
            {child}
          </li>
        ))}
      </ul>
    </div>
  );
}
