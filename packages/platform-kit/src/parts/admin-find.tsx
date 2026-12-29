"use client";

import { Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { buttonClasses } from "#lib/button-classes";
import { controlClasses } from "#lib/control-classes";
import { cn } from "#lib/utils";

export type AdminFindProps = {
  /** The page that shows the results. */
  action: string;
  /** What the search box is for, read out by screen readers. */
  label: string;
  placeholder: string;
  search: string;
  order: string;
  orderLabel: string;
  orders: { value: string; label: string }[];
  /** A new search or order, a moment after the last letter. */
  onAsk: (asked: { search: string; order: string }) => void;
};

/**
 * A search box and an order, in the address as `q` and `sort`. With the page's script it asks as they change; without
 * it, it is a plain form: Enter searches, and a button appears for the order.
 */
export function AdminFind({ action, label, placeholder, search, order, orderLabel, orders, onAsk }: AdminFindProps) {
  const box = useRef<HTMLInputElement>(null);
  const sorting = useRef<HTMLSelectElement>(null);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ask = (wait: number) => {
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => onAsk({ search: box.current!.value.trim(), order: sorting.current!.value }), wait);
  };
  useEffect(() => () => clearTimeout(waiting.current), []);
  const shown = useRef({ search, order });
  useEffect(() => {
    // The address is as it was, so what differs was typed or picked before the page's script worked.
    if (shown.current.search === search && shown.current.order === order) {
      if (box.current!.value.trim() !== search || sorting.current!.value !== order) ask(0);
      return;
    }
    shown.current = { search, order };
    // The address changed by something else, such as "Clear search" or Back. What is being typed stays.
    if (document.activeElement !== box.current) box.current!.value = search;
    sorting.current!.value = order;
  }, [search, order]);

  return (
    <form
      role="search"
      aria-label={label}
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        ask(0);
      }}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-3"
    >
      <div className="relative min-w-[min(100%,14rem)] flex-[0_1_24rem] max-sm:flex-auto">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-[11px] size-4 -translate-y-1/2 text-muted-foreground" />
        <input ref={box} type="search" name="q" aria-label={label} placeholder={placeholder} defaultValue={search} autoComplete="off" onChange={() => ask(300)} className={cn(controlClasses, "h-[2.375rem] pr-3 pl-9 pointer-coarse:h-11")} />
      </div>
      <select ref={sorting} name="sort" aria-label={orderLabel} defaultValue={order} autoComplete="off" onChange={() => ask(0)} className={cn(controlClasses, "h-[2.375rem] px-2.5 pointer-coarse:h-11 max-sm:w-full sm:w-auto")}>
        {orders.map((each) => (
          <option key={each.value} value={each.value}>
            {each.label}
          </option>
        ))}
      </select>
      <noscript>
        {/* Not the kit's Button, which waits for the script before it takes a press. */}
        <button type="submit" className={buttonClasses({ variant: "outline" })}>
          Show
        </button>
      </noscript>
    </form>
  );
}
