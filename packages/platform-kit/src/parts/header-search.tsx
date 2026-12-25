"use client";

import { useEffect, useRef } from "react";
import { useStarted } from "#lib/early";
import { SearchBox, type SearchBoxProps } from "#parts/search-box";

export type HeaderSearchProps = SearchBoxProps & {
  /** Off for a second box on the same page, such as a preview. */
  slashKey?: boolean;
};

/** The search box in the header: as wide as its place, and "/" puts the cursor in it from anywhere on the page. */
export function HeaderSearch({ slashKey = true, ...search }: HeaderSearchProps) {
  const box = useRef<HTMLDivElement>(null);
  // Without the page's script the key does nothing, so it isn't offered.
  const started = useStarted();
  useEffect(() => {
    if (!slashKey) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const at = event.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) || at.isContentEditable || at.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      event.preventDefault();
      box.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [slashKey]);

  return (
    <div ref={box} className="group relative w-full min-w-0 [&>form]:w-full [&_input]:pr-10 pointer-fine:[&_input]:h-10">
      <SearchBox {...search} />
      {slashKey && started && (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm border px-[0.4375rem] py-1 font-sans text-meta leading-none font-semibold text-muted-foreground group-has-[input:focus]:hidden group-has-[input:not(:placeholder-shown)]:hidden max-[52rem]:hidden"
        >
          /
        </kbd>
      )}
    </div>
  );
}
