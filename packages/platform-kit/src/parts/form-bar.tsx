"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Space kept between what has the focus and the bar. */
const GAP = 12;

/** The caret while writing, so a tall editor isn't treated as one big field. Otherwise the whole field. */
function focusedBox(field: Element) {
  const selection = document.getSelection();
  if (field instanceof HTMLElement && field.isContentEditable && selection?.rangeCount) {
    const range = selection.getRangeAt(0);
    let box = range.getBoundingClientRect();
    // An empty line has no box of its own.
    if (!box.height) {
      const node = range.startContainer;
      box = (node instanceof Element ? node : node.parentElement)?.getBoundingClientRect() ?? box;
    }
    if (box.height) return box;
  }
  return field.getBoundingClientRect();
}

/** The row with a SaveState and the page's buttons. It stays at the bottom of the screen, a little wider than the fields, so the ring around a chosen one doesn't show beside it. */
export function FormBar({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = bar.current!;
    const root = document.documentElement;
    const before = root.style.scrollPaddingBottom;
    // So the browser's own scrolling to a field or a link stops above the bar.
    const pad = () => (root.style.scrollPaddingBottom = `${element.offsetHeight + GAP}px`);
    const sizes = new ResizeObserver(pad);
    sizes.observe(element);
    pad();

    let frame = 0;
    const uncover = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        // Nothing in a dialog or a menu is under the bar: those are drawn above it.
        if (!field || field === document.body || element.contains(field) || field.closest("[role=dialog], [role=alertdialog], [role=menu]")) return;
        // A mouse on a button doesn't ask for a scroll: moving it under the pointer would lose the click.
        if (!field.matches(":focus-visible") && !(field instanceof HTMLElement && field.isContentEditable)) return;
        const over = element.getBoundingClientRect();
        // Only while the bar is stuck to the bottom. Higher up it scrolls along, and covers nothing.
        if (over.bottom < window.innerHeight - 1 || over.top > window.innerHeight) return;
        const box = focusedBox(field);
        if (box.top >= over.bottom || box.right <= over.left || box.left >= over.right) return;
        // Never so far that the top of the field leaves the screen.
        const by = Math.min(box.bottom + GAP - over.top, box.top - GAP);
        if (by > 0) window.scrollBy({ top: by, behavior: "instant" });
      });
    };
    const events = ["focusin", "input", "keyup"] as const;
    for (const event of events) document.addEventListener(event, uncover);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      for (const event of events) document.removeEventListener(event, uncover);
      root.style.scrollPaddingBottom = before;
    };
  }, []);

  return (
    <div ref={bar} data-form-bar="" className="sticky bottom-0 z-20 -mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 flex-wrap items-center justify-end gap-2 border-t bg-background px-1.5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] *:first:mr-auto">
      {children}
    </div>
  );
}
