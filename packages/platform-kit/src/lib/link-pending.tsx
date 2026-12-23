"use client";

import { useLinkStatus } from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** A thin bar across the top of the window while the page behind the link is on its way. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!pending) return;
    // A fast page shows nothing.
    const timer = setTimeout(() => setLate(true), 200);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [pending]);
  if (!pending || !late) return null;
  // In the body, because a card that lifts on hover would otherwise hold it inside itself. A border,
  // because a background disappears in Windows high contrast.
  return createPortal(<span aria-hidden="true" data-link-pending="" className="pointer-events-none fixed inset-x-0 top-0 z-60 animate-pulse border-t-[3px] border-primary" />, document.body);
}
