/** Checked by tsc: no exported part takes className or style. */
import type * as kit from "../src/index";

type Styling = {
  [K in keyof typeof kit]: (typeof kit)[K] extends (props: infer Props) => unknown ? Extract<keyof Props, "className" | "style"> : never;
}[keyof typeof kit];

export const noPartTakesStyling: [Styling] extends [never] ? true : Styling = true;
