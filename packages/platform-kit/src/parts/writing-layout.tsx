"use client";

import { List } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { cn } from "#lib/utils";
import { useUncovered } from "#lib/use-uncovered";

export type WritingLayoutProps = {
  /** Written to data-page, like a Page's. */
  name?: string;
  /** The page's h1, read out and not seen: the title to write is a field. */
  title: string;
  /** Usually a WritingOutline. */
  outline: ReactNode;
  /** The lesson: its title and its text. The SkipLink goes here, past the outline. */
  children: ReactNode;
  /** Whether the page is saved, and what can be done next. */
  end: ReactNode;
  /** Help that can be read at any time, such as a TypingHelp. */
  help: ReactNode;
  /** What opens the outline and the help on a phone. */
  foldLabel?: string;
  /** For a preview shown inside another page: draws a div, because a document has one main. */
  embedded?: boolean;
};

/**
 * The page where a lesson is written. On a wide screen it runs from side to side like a lesson: the outline at the left,
 * the sheet in the middle, the end and the help at the right. Narrower, those two stand under the outline and the end
 * stays at the bottom of the screen. On a phone the outline and the help fold away.
 */
export function WritingLayout({ name, title, outline, children, end, help, foldLabel = "Lessons and what you can type", embedded }: WritingLayoutProps) {
  const [open, setOpen] = useState(false);
  const outlineId = useId();
  const bar = useRef<HTMLDivElement>(null);
  useUncovered(bar);
  const Tag = embedded ? "div" : "main";
  const Title = embedded ? "p" : "h1";
  const folded = !open && "max-lg:hidden";
  return (
    <Tag
      data-page={name}
      className={cn(
        "mx-auto flex w-full min-w-0 flex-1 flex-col gap-3 px-4 pt-4 sm:px-6",
        "lg:grid lg:max-w-[72rem] lg:grid-cols-[16rem_minmax(0,1fr)] lg:grid-rows-[1fr_auto] lg:items-start lg:gap-x-10 lg:pt-6",
        "min-[78rem]:max-w-[87rem] min-[78rem]:grid-cols-[minmax(15rem,17.5rem)_minmax(0,1fr)_minmax(11rem,13rem)] min-[78rem]:grid-rows-1",
        "min-[93.75rem]:max-w-[100rem] min-[93.75rem]:grid-cols-[19rem_minmax(0,1fr)_16rem] min-[93.75rem]:gap-x-14",
        "min-[112.5rem]:max-w-none min-[112.5rem]:grid-cols-[22rem_minmax(0,1fr)_18rem] min-[112.5rem]:gap-x-18",
      )}
    >
      {/* Below 78rem its parts take their own places in the page's column; see the order of each. */}
      <div className="contents lg:sticky lg:top-6 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex lg:max-h-[calc(100dvh-3rem)] lg:flex-col lg:gap-5 min-[78rem]:contents">
        <div className="order-1 lg:hidden">
          <button type="button" aria-expanded={open} aria-controls={outlineId} onClick={() => setOpen(!open)} className={cn(buttonClasses({ variant: "outline", size: "sm" }), open && "border-transparent bg-accent text-accent-foreground")}>
            <List aria-hidden="true" className="size-4 shrink-0" />
            {foldLabel}
          </button>
        </div>
        <div id={outlineId} className={cn("order-2 flex min-h-0 min-w-0 flex-col max-lg:max-h-[60dvh] max-lg:border-b max-lg:pb-3 lg:min-h-36 lg:flex-1", "min-[78rem]:sticky min-[78rem]:top-6 min-[78rem]:col-start-1 min-[78rem]:row-start-1 min-[78rem]:max-h-[calc(100dvh-3rem)]", folded)}>
          {outline}
        </div>
        <div className="contents lg:flex lg:flex-none lg:flex-col lg:gap-5 lg:border-t lg:pt-5 min-[78rem]:sticky min-[78rem]:top-6 min-[78rem]:col-start-3 min-[78rem]:row-start-1 min-[78rem]:max-h-[calc(100dvh-3rem)] min-[78rem]:overflow-y-auto min-[78rem]:border-t-0 min-[78rem]:pt-0 min-[78rem]:[scrollbar-width:thin]">
          {/* Named like a FormBar, so what looks for the page's buttons finds them here too. */}
          <div ref={bar} data-form-bar="" className="order-5 lg:order-none max-lg:sticky max-lg:bottom-0 max-lg:z-20 max-lg:mt-auto max-lg:-mx-4 max-lg:border-t max-lg:bg-background max-lg:px-4 max-lg:pt-2.5 max-lg:pb-[max(10px,env(safe-area-inset-bottom))] sm:max-lg:-mx-6 sm:max-lg:px-6">
            {end}
          </div>
          {/* A low screen has no room for it beside the outline. */}
          <div className={cn("order-3 lg:order-none max-lg:border-b max-lg:pb-4 min-[78rem]:border-t min-[78rem]:pt-5 lg:max-[78rem]:[@media(max-height:52rem)]:hidden", folded)}>{help}</div>
        </div>
      </div>
      <div
        // Where the SkipLink goes. It takes the focus, but is no control, so it draws no ring.
        id={embedded ? undefined : "content"}
        tabIndex={embedded ? undefined : -1}
        className="order-4 mx-auto flex w-full min-w-0 max-w-[41rem] flex-col gap-4 pb-10 outline-none lg:col-start-2 lg:row-span-2 lg:row-start-1 min-[78rem]:row-span-1"
      >
        <Title className="sr-only">{title}</Title>
        {children}
      </div>
    </Tag>
  );
}
