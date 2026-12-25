"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import type { Saver, SaveState } from "@/saving";
import { savedEvent } from "./use-saving";

type Options<Value, Result> = {
  saver: Saver<Value, Result>;
  state: SaveState;
  /** Changes from an earlier visit are on offer. */
  found: boolean;
  published: boolean;
  /** Something is typed that a new copy of the page could take off the screen. */
  typing?: boolean;
  /** Whether the last save was refused because the course is published. */
  refusedAsPublished: () => boolean;
};

/**
 * Asks the server for the page again: Back can show an old copy of it, and another tab can change what's there. What
 * comes back is only taken over when `saver.startFrom` agrees.
 *
 * Never while something isn't saved: after a session ended the answer is the sign-in page, and for someone else it's
 * "not found". Either would take the form, and the text in it, off the screen.
 */
export function useAskingAgain<Value, Result>({ saver, state, found, published, typing = false, refusedAsPublished }: Options<Value, Result>) {
  const router = useRouter();
  const again = useCallback(() => {
    console.log(`DBG again unsaved=${saver.unsaved} online=${navigator.onLine}`);
    if (!saver.unsaved && navigator.onLine) router.refresh();
  }, [router, saver]);
  const half = useRef(typing);
  useEffect(() => void (half.current = typing));
  /** When nothing was pressed: not while something is half typed. */
  const unasked = useCallback(() => {
    if (!half.current) again();
  }, [again]);

  useEffect(() => {
    unasked();
    const seen = () => document.visibilityState === "visible" && unasked();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [unasked]);
  // Another page's save arrived after this one asked for itself: what it got may be old.
  useEffect(() => {
    const landed = (event: Event) => (console.log(`DBG landed other=${(event as CustomEvent).detail !== saver} half=${half.current}`), (event as CustomEvent).detail !== saver && unasked());
    addEventListener(savedEvent, landed);
    return () => removeEventListener(savedEvent, landed);
  }, [unasked, saver]);
  // Changes were left behind: the save that was on its way when this page was left may have arrived by now.
  useEffect(() => {
    if (!found) return;
    const timer = setTimeout(unasked, 1_000);
    return () => clearTimeout(timer);
  }, [found, unasked]);
  // A save was refused because the course got published meanwhile: look. The server has
  // just answered this member, so it's safe to ask although something isn't saved.
  const before = useRef(state.kind);
  useEffect(() => {
    if (before.current === "saving" && state.kind === "unsaved" && !published && refusedAsPublished()) router.refresh();
    before.current = state.kind;
  }, [state.kind, published, router, refusedAsPublished]);

  return again;
}
