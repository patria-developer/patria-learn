"use client";

import { LayoutGrid, List } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { cn } from "#lib/utils";

/**
 * Covers or rows, kept in the reader's own browser under "catalog-view" and nowhere else. A phone always gets rows.
 * Its script is also written into the page, so it uses nothing from outside itself. It marks the box with data-views
 * around the switch, such as a preview, and without one the whole page, which Next keeps while its address changes.
 */
function show(at: Element | null, chosen?: "cards" | "list") {
  const marked = at?.closest("[data-views]") ?? document.documentElement;
  let view = chosen;
  try {
    if (chosen) localStorage.setItem("catalog-view", chosen);
    else view = localStorage.getItem("catalog-view") === "list" ? "list" : "cards";
  } catch {
    // This browser keeps nothing, so a choice lasts until the page is loaded again.
  }
  if (view === "list" || matchMedia("(max-width: 40rem)").matches) marked.setAttribute("data-view", "list");
  else marked.removeAttribute("data-view");
}

/**
 * Turns the CourseCards and Shelves of the page into rows and back. Without a script they are covers. Put it before them
 * in the page: its script sets the choice before they are drawn.
 */
export function ViewSwitch() {
  const group = useRef<HTMLDivElement>(null);
  // Unknown on the server and until the page's script works.
  const [list, setList] = useState<boolean>();
  useLayoutEffect(() => {
    const marked = group.current!.closest("[data-views]") ?? document.documentElement;
    const look = () => setList(marked.getAttribute("data-view") === "list");
    const apply = () => show(group.current);
    const observer = new MutationObserver(look);
    observer.observe(marked, { attributeFilter: ["data-view"] });
    apply();
    look();
    const phone = matchMedia("(max-width: 40rem)");
    phone.addEventListener("change", apply);
    // Chosen in another tab.
    addEventListener("storage", apply);
    return () => {
      observer.disconnect();
      phone.removeEventListener("change", apply);
      removeEventListener("storage", apply);
    };
  }, []);

  const pick = (view: "cards" | "list") => {
    const apply = () => show(group.current, view);
    // What stays moves to its new place, where the browser can and the reader didn't turn movement off.
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(() => flushSync(apply));
    else apply();
  };
  const button = (view: "cards" | "list", name: string, Glyph: typeof List) => (
    <button
      type="button"
      // Until the page's script works there is no saying which one is on.
      aria-pressed={list === undefined ? undefined : list === (view === "list")}
      disabled={list === undefined}
      onClick={() => pick(view)}
      className={cn("grid size-[2.125rem] cursor-pointer place-items-center -outline-offset-2 pointer-coarse:size-11", list === (view === "list") ? "bg-selected text-accent-foreground" : "text-muted-foreground hover:bg-muted")}
    >
      <Glyph aria-hidden="true" className="size-[1.125rem]" />
      <span className="sr-only">{name}</span>
    </button>
  );
  return (
    <>
      <div ref={group} role="group" aria-label="Show as" className="flex shrink-0 overflow-hidden rounded-lg border border-input max-sm:hidden print:hidden">
        {button("cards", "Covers", LayoutGrid)}
        {button("list", "List", List)}
      </div>
      {/* In the browser it is only text: React reports an error for a script that it can't run. */}
      <script type={typeof window === "undefined" ? undefined : "application/json"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(${show})(document.currentScript)` }} />
    </>
  );
}
