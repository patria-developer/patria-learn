"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

/**
 * Shows a change of what's inside as movement: what stays goes to its new place, such as a row that moves to another
 * list. Parts that move have a view-transition-name. Without motion, or in a browser that can't, it changes at once.
 */
export function Moving({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(children);
  useLayoutEffect(() => {
    if (children === shown) return;
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(children);
    const transition = document.startViewTransition(() => flushSync(() => setShown(children)));
    // Skipped, for one that started right after it: the change is made all the same.
    transition.ready.catch(() => {});
  }, [children]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}
