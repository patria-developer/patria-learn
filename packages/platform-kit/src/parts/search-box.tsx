"use client";

import { Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { controlClasses } from "#lib/control-classes";
import { cn } from "#lib/utils";

export type SearchBoxProps = {
  /** The page that shows the results. */
  action?: string;
  /** The name of the query in the address. */
  name?: string;
  defaultValue?: string;
  label?: string;
  placeholder?: string;
  /** Other values to keep in the address, such as the picked topic. */
  keep?: Record<string, string>;
};

/** A plain form: pressing Enter searches, with or without JavaScript. */
export function SearchBox({ action = "/", name = "q", defaultValue, label = "Search courses and lessons", placeholder = label, keep }: SearchBoxProps) {
  const form = useRef<HTMLFormElement>(null);
  // Back can show the page as it was left, with the next search already typed over this one.
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) form.current?.reset();
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);

  return (
    <form ref={form} role="search" aria-label={label} action={action} className="relative w-full min-w-0 sm:w-80">
      {keep && Object.entries(keep).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-[11px] size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        // A new value from the address replaces what was typed.
        key={defaultValue}
        type="search"
        name={name}
        aria-label={label}
        placeholder={placeholder}
        defaultValue={defaultValue}
        // Otherwise the browser puts back what was typed last on this page, which isn't what it shows.
        autoComplete="off"
        className={cn(controlClasses, "h-[2.375rem] pr-3 pl-9 text-ellipsis pointer-coarse:h-11")}
      />
    </form>
  );
}
