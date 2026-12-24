"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** How wide TopicFilter fades out at the side where more follow, in pixels. What is under it can't be read. */
const fade = 56;

/**
 * A box that scrolls by itself. When the current link in it is out of sight, the box opens there. Without a script it
 * opens at its start. While something is hidden past its right side, it has data-more.
 */
export function ScrollToCurrent({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<{ scrolls: boolean; href?: string | null }>({ scrolls: false });
  // After every render, because Next keeps the page, and with it this box, when only ?topic= changes.
  useLayoutEffect(() => {
    const box = ref.current!;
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
    return () => {
      watch.disconnect();
      box.removeEventListener("scroll", more);
    };
  });
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
