"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** How wide QuickFilter fades out at the side where more follow, in pixels. What is under it can't be read. */
const fade = 56;
/** How far down the boxes with a `keep` were, until the page is loaded anew. */
const kept = new Map<string, number>();

/**
 * A box that scrolls by itself. When the current link in it is out of sight, the box opens there. Without a script it
 * opens at its start. While something is hidden past its right side, it has data-more.
 *
 * With `keep`, the box of the next page that has the same `keep` starts where this one was left, so a list doesn't
 * jump from lesson to lesson.
 */
export function ScrollToCurrent({ className, keep, children }: { className: string; keep?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<{ scrolls: boolean; href?: string | null; started?: boolean }>({ scrolls: false });
  // After every render, because Next keeps the page, and with it this box, when only ?topic= changes.
  useLayoutEffect(() => {
    const box = ref.current!;
    // Once, before it is looked at for the first time.
    const left = keep === undefined || last.current.started || !box.clientHeight ? undefined : kept.get(keep);
    if (box.clientHeight) last.current.started = true;
    if (left !== undefined) {
      box.scrollTop = left;
      const link = box.querySelector('[aria-current="page"]')?.getBoundingClientRect();
      const seen = box.getBoundingClientRect();
      // Where the reader left it, only while the current link can be seen there.
      if (link && (link.top < seen.top || link.bottom > seen.bottom)) box.scrollTop = 0;
    }
    const remember = () => {
      if (keep !== undefined && box.clientHeight) kept.set(keep, box.scrollTop);
    };
    const more = () => box.toggleAttribute("data-more", box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
    const open = () => {
      const { scrolls, href } = last.current;
      // Not while it is hidden, or while all of it fits: then there is nothing to open yet.
      last.current.scrolls = box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1;
      const link = box.querySelector('[aria-current="page"]');
      if (!last.current.scrolls || !link) return;
      last.current.href = link.getAttribute("href");
      // Where the reader left it, it stays, until another link is the current one.
      const another = href !== undefined && href !== last.current.href;
      if (!another && (scrolls || box.scrollTop || box.scrollLeft)) return;
      const current = link.getBoundingClientRect();
      const seen = box.getBoundingClientRect();
      // In the middle, or at its first letters when it is larger than the box.
      if (current.top < seen.top || current.bottom > seen.bottom) box.scrollTop += current.top - seen.top - Math.max(0, (seen.height - current.height) / 2);
      if (current.left < seen.left || current.right > seen.right - fade) box.scrollLeft += current.left - seen.left - Math.max(0, (seen.width - current.width) / 2);
    };
    const look = () => {
      open();
      more();
    };
    look();
    // A box can start to scroll later: a folded list, the list beside the page, or the topics once someone turns their phone.
    const watch = new ResizeObserver(look);
    watch.observe(box);
    box.addEventListener("scroll", more, { passive: true });
    box.addEventListener("scroll", remember, { passive: true });
    return () => {
      watch.disconnect();
      box.removeEventListener("scroll", more);
      box.removeEventListener("scroll", remember);
    };
  });
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
