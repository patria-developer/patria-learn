"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "#lib/link";
import { GoogleKeeps } from "#parts/google-keeps";

export type SignInPanelProps = {
  /** The button that signs in, or why there is none. */
  children?: ReactNode;
  /** On the sign-in page itself there is no panel: the word is a link to the page, marked as where you are. */
  page?: string;
};

const word = "flex cursor-pointer list-none items-center rounded-lg px-3 py-2 font-semibold whitespace-nowrap no-underline select-none hover:bg-muted pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden";

/**
 * "Sign in", which opens under the header, so the reader stays where they are. A <details>, so it opens without
 * JavaScript. With it, Escape and a press or the focus going elsewhere close it.
 */
export function SignInPanel({ children, page }: SignInPanelProps) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const details = panel.current;
    if (!details) return;
    const close = () => void (details.open = false);
    const pressed = (event: MouseEvent) => {
      if (details.open && !details.contains(event.target as Node)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !details.open) return;
      close();
      details.querySelector("summary")!.focus();
    };
    const left = (event: FocusEvent) => {
      if (details.open && event.relatedTarget && !details.contains(event.relatedTarget as Node)) close();
    };
    document.addEventListener("click", pressed);
    document.addEventListener("keydown", key);
    details.addEventListener("focusout", left);
    return () => {
      document.removeEventListener("click", pressed);
      document.removeEventListener("keydown", key);
      details.removeEventListener("focusout", left);
    };
  }, [page]);

  if (page) {
    return (
      <Link href={page} aria-current="page" className={word}>
        Sign in
      </Link>
    );
  }
  return (
    <details ref={panel} className="group relative">
      <summary className={`${word} group-open:bg-muted`}>Sign in</summary>
      <div className="absolute top-[calc(100%+0.5rem)] right-0 z-30 grid w-[min(21rem,calc(100vw-2rem))] gap-3 rounded-leaf border bg-popover p-4 text-popover-foreground shadow-pop">
        {children}
        <GoogleKeeps />
      </div>
    </details>
  );
}
