/** Checked by tsc: no exported part takes className or style. A test keeps this list complete. */
import type * as p0 from "../src/parts/alert";
import type * as p1 from "../src/parts/avatar";
import type * as p2 from "../src/parts/badge";
import type * as p3 from "../src/parts/breadcrumb";
import type * as p4 from "../src/parts/button";
import type * as p5 from "../src/parts/callout";
import type * as p6 from "../src/parts/card";
import type * as p7 from "../src/parts/code-block";
import type * as p8 from "../src/parts/confirm-dialog";
import type * as p9 from "../src/parts/course-card";
import type * as p10 from "../src/parts/course-cover";
import type * as p11 from "../src/parts/course-grid";
import type * as p12 from "../src/parts/dialog";
import type * as p13 from "../src/parts/field";
import type * as p14 from "../src/parts/heading";
import type * as p15 from "../src/parts/input";
import type * as p16 from "../src/parts/lesson-body";
import type * as p17 from "../src/parts/lesson-list";
import type * as p18 from "../src/parts/lesson-nav";
import type * as p19 from "../src/parts/logo";
import type * as p20 from "../src/parts/menu";
import type * as p21 from "../src/parts/mode-scope";
import type * as p22 from "../src/parts/page";
import type * as p23 from "../src/parts/page-header";
import type * as p24 from "../src/parts/pagination";
import type * as p25 from "../src/parts/radio-group";
import type * as p26 from "../src/parts/row";
import type * as p27 from "../src/parts/search-box";
import type * as p28 from "../src/parts/section";
import type * as p29 from "../src/parts/select";
import type * as p30 from "../src/parts/sidebar-layout";
import type * as p31 from "../src/parts/site-footer";
import type * as p32 from "../src/parts/site-header";
import type * as p33 from "../src/parts/skeleton";
import type * as p34 from "../src/parts/skip-link";
import type * as p35 from "../src/parts/stack";
import type * as p36 from "../src/parts/state-message";
import type * as p37 from "../src/parts/table";
import type * as p38 from "../src/parts/text";
import type * as p39 from "../src/parts/text-link";
import type * as p40 from "../src/parts/textarea";
import type * as p41 from "../src/parts/toast";
import type * as p42 from "../src/parts/topic-filter";

type Parts = typeof p0
  & typeof p1
  & typeof p2
  & typeof p3
  & typeof p4
  & typeof p5
  & typeof p6
  & typeof p7
  & typeof p8
  & typeof p9
  & typeof p10
  & typeof p11
  & typeof p12
  & typeof p13
  & typeof p14
  & typeof p15
  & typeof p16
  & typeof p17
  & typeof p18
  & typeof p19
  & typeof p20
  & typeof p21
  & typeof p22
  & typeof p23
  & typeof p24
  & typeof p25
  & typeof p26
  & typeof p27
  & typeof p28
  & typeof p29
  & typeof p30
  & typeof p31
  & typeof p32
  & typeof p33
  & typeof p34
  & typeof p35
  & typeof p36
  & typeof p37
  & typeof p38
  & typeof p39
  & typeof p40
  & typeof p41
  & typeof p42;

/** Each member of a union of props is looked at: keyof on the union itself sees only shared names. */
type Keys<P> = P extends unknown ? Extract<keyof P, "className" | "style"> : never;
type Styling<Exports> = {
  [K in keyof Exports]: Exports[K] extends (props: infer Props) => unknown ? Keys<Props> : never;
}[keyof Exports];

export const noPartTakesStyling: [Styling<Parts>] extends [never] ? true : Styling<Parts> = true;

/** A union with a className in one member only must be refused. */
type Sneaky = { Part: (props: { a: 1; className?: string } | { a: 2 }) => null };
export const aUnionIsRefused: [Styling<Sneaky>] extends [never] ? never : "className" = "className";
