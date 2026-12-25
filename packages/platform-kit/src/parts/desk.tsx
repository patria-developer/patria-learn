import type { ReactNode } from "react";

export type DeskProps = {
  /** The work itself, at the left. */
  outline: ReactNode;
  /** What is said about it, in the middle. */
  about: ReactNode;
  /** A `FormBar beside`: at the right on a wide screen, and at the bottom of the screen on a smaller one. */
  bar: ReactNode;
  /** Under the bar, such as a way to delete it all. */
  foot?: ReactNode;
};

/** The page on which something is put together: three columns on a wide screen, two on a smaller one, one on a phone. The order of the page is the order on the screen. */
export function Desk({ outline, about, bar, foot }: DeskProps) {
  return (
    <div className="flex min-w-0 flex-col gap-8 min-[76rem]:grid min-[76rem]:grid-cols-[minmax(0,1fr)_17rem] min-[76rem]:items-start min-[76rem]:gap-10">
      <div className="grid min-w-0 grid-cols-1 items-start gap-10 min-[56rem]:grid-cols-[minmax(0,1fr)_22rem] min-[76rem]:grid-cols-[minmax(0,1fr)_21rem] min-[110rem]:grid-cols-[minmax(0,1fr)_30rem] min-[110rem]:gap-16">
        <div className="min-w-0">{outline}</div>
        <div className="min-w-0">{about}</div>
      </div>
      <div className="contents min-[76rem]:sticky min-[76rem]:top-4 min-[76rem]:flex min-[76rem]:min-w-0 min-[76rem]:flex-col min-[76rem]:gap-6">
        {bar}
        {foot && <div className="flex min-w-0 justify-end min-[76rem]:justify-start">{foot}</div>}
      </div>
    </div>
  );
}
