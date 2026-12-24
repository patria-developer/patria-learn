/** Checked by tsc: no exported part takes className or style. A test keeps this list complete. */
type Parts =
  & typeof import("../src/parts/alert")
  & typeof import("../src/parts/avatar")
  & typeof import("../src/parts/badge")
  & typeof import("../src/parts/breadcrumb")
  & typeof import("../src/parts/button")
  & typeof import("../src/parts/callout")
  & typeof import("../src/parts/card")
  & typeof import("../src/parts/code-block")
  & typeof import("../src/parts/confirm-dialog")
  & typeof import("../src/parts/cover-picker")
  & typeof import("../src/parts/course-card")
  & typeof import("../src/parts/course-cover")
  & typeof import("../src/parts/course-grid")
  & typeof import("../src/parts/course-header")
  & typeof import("../src/parts/dialog")
  & typeof import("../src/parts/field")
  & typeof import("../src/parts/form")
  & typeof import("../src/parts/form-bar")
  & typeof import("../src/parts/hold")
  & typeof import("../src/parts/heading")
  & typeof import("../src/parts/inline-text")
  & typeof import("../src/parts/item-list")
  & typeof import("../src/parts/input")
  & typeof import("../src/parts/lesson-body")
  & typeof import("../src/parts/lesson-editor")
  & typeof import("../src/parts/lesson-image")
  & typeof import("../src/parts/lesson-list")
  & typeof import("../src/parts/lesson-nav")
  & typeof import("../src/parts/logo")
  & typeof import("../src/parts/google-button")
  & typeof import("../src/parts/menu")
  & typeof import("../src/parts/mode-scope")
  & typeof import("../src/parts/mode-switch")
  & typeof import("../src/parts/name-form")
  & typeof import("../src/parts/outline-editor")
  & typeof import("../src/parts/page")
  & typeof import("../src/parts/page-header")
  & typeof import("../src/parts/pagination")
  & typeof import("../src/parts/radio-group")
  & typeof import("../src/parts/row")
  & typeof import("../src/parts/save-state")
  & typeof import("../src/parts/search-box")
  & typeof import("../src/parts/section")
  & typeof import("../src/parts/select")
  & typeof import("../src/parts/share-picture")
  & typeof import("../src/parts/sidebar-layout")
  & typeof import("../src/parts/filter-layout")
  & typeof import("../src/parts/filter-list")
  & typeof import("../src/parts/quick-filter")
  & typeof import("../src/parts/split")
  & typeof import("../src/parts/site-footer")
  & typeof import("../src/parts/site-header")
  & typeof import("../src/parts/skeleton")
  & typeof import("../src/parts/skip-link")
  & typeof import("../src/parts/stack")
  & typeof import("../src/parts/state-message")
  & typeof import("../src/parts/table")
  & typeof import("../src/parts/text")
  & typeof import("../src/parts/text-link")
  & typeof import("../src/parts/textarea")
  & typeof import("../src/parts/toast")
  & typeof import("../src/parts/video");

/** Each member of a union of props is looked at: keyof on the union itself sees only shared names. */
type Keys<P> = P extends unknown ? Extract<keyof P, "className" | "style"> : never;
type Styling<Exports> = {
  [K in keyof Exports]: Exports[K] extends (props: infer Props) => unknown ? Keys<Props> : never;
}[keyof Exports];

export const noPartTakesStyling: [Styling<Parts>] extends [never] ? true : Styling<Parts> = true;

/** A union with a className in one member only must be refused. */
type Sneaky = { Part: (props: { a: 1; className?: string } | { a: 2 }) => null };
export const aUnionIsRefused: [Styling<Sneaky>] extends [never] ? never : "className" = "className";
