import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type DeskSectionProps = {
  /** For jump links. */
  id: string;
  title: string;
  /** How many there are, such as "12" or "3 of 57". */
  count?: string;
  note?: string;
  children: ReactNode;
};

/** One list of the desk, with its heading. */
export function DeskSection({ id, title, count, note, children }: DeskSectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex min-w-0 scroll-mt-20 flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={`${id}-title`} className="text-h2">
          {title}
        </h2>
        {count && <span className="text-meta text-muted-foreground">{count}</span>}
      </div>
      {note && <p className="max-w-[34rem] text-muted-foreground">{note}</p>}
      {children}
    </section>
  );
}

export type AdminDeskProps = {
  title: string;
  /** Beside the title: what narrows the lists. */
  find?: ReactNode;
  /** Under the title, such as an AnswerLine. */
  answer?: ReactNode;
  /** What the links to the sections are called, for screen readers. */
  jumpLabel?: string;
  /** Links to the sections, for where they stand below each other. */
  jump: { href: string; label: string; count?: number }[];
  /** The long list, then the two short ones. Each is a DeskSection. */
  first: ReactNode;
  second: ReactNode;
  third: ReactNode;
};

/**
 * Three lists to work in. On a wide screen they stand side by side and the short two stay beside the long one while it
 * scrolls, so what moves to another list is seen arriving. Narrower, the short two stand beside it below each other,
 * and on a phone all three, with links to jump between them.
 */
export function AdminDesk({ title, find, answer, jumpLabel = "On this page", jump, first, second, third }: AdminDeskProps) {
  // Where the short lists stay in view, under the answer.
  const stays = "min-[100rem]:[@media(min-height:58rem)]:sticky min-[100rem]:[@media(min-height:58rem)]:top-16";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-4 text-title max-sm:w-full">{title}</h1>
        {find}
      </div>
      {answer}
      <nav aria-label={jumpLabel} className="-ml-2 flex flex-wrap gap-1 lg:hidden">
        {jump.map((to) => (
          <a key={to.href} href={to.href} className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-ui font-semibold hover:bg-muted pointer-coarse:min-h-11">
            {to.label}
            {to.count !== undefined && <span className="text-meta text-muted-foreground">{to.count}</span>}
          </a>
        ))}
      </nav>
      <div className="grid min-w-0 grid-cols-1 items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:grid-rows-[auto_1fr] min-[100rem]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,24rem)] min-[100rem]:grid-rows-1 min-[100rem]:gap-x-16">
        <div className="min-w-0 lg:row-span-2 min-[100rem]:row-span-1">{first}</div>
        <div className={cn("min-w-0", stays)}>{second}</div>
        <div className={cn("min-w-0 lg:col-start-2 min-[100rem]:col-start-3 min-[100rem]:row-start-1", stays)}>{third}</div>
      </div>
    </>
  );
}
