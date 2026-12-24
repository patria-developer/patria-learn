"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { change } from "@/change";
import { Saver, type SaveState, type Sent } from "@/saving";
import { signedOut } from "@/sign-out";
import { findUnsaved, forgetUnsaved, keepUnsaved } from "@/unsaved";

type Options<Value, Result> = {
  memberId: string;
  /** Where this page is saved. */
  path: string;
  /** What the server has, and its revision. */
  current: Value;
  revision: number;
  /** Drafts and unpublished courses save by themselves. */
  itself: boolean;
  /** Something is typed on the page that isn't part of what gets saved yet. Closing the tab asks about it too. */
  typing?: boolean;
  onSaved?: (value: Value, result: Result) => void;
};

/** Sent on the window when a save lands, also one of a page that has been left. `detail` is the saver that sent it. */
export const savedEvent = "patria:saved";

/** Savers of pages that were left with something not saved, by member and page. They go on trying. */
const leftBehind = new Map<string, { stop: () => void }>();

/** Saves a page while someone works on it. The rules are in `saving.ts`; this only ties them to the page. */
export function useSaving<Value extends object, Result = object>({ memberId, path, current, revision, itself, typing = false, onSaved }: Options<Value, Result>) {
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const saved = useRef(onSaved);
  useEffect(() => void (saved.current = onSaved));
  const half = useRef(typing);
  useEffect(() => void (half.current = typing));
  /** The same as `state`, for who waits for it between two drawings. */
  const now = useRef(state);
  /** The last save was refused because the course is published: only the button saves from then on. */
  const published = useRef(false);
  const refusedAsPublished = useCallback(() => published.current, []);
  const key = `${memberId}:${path}`;
  // One saver for as long as the page is open. It keeps its own count of revisions.
  const [saver] = useState(() => {
    const made: Saver<Value, Result> = new Saver<Value, Result>({
      revision,
      itself,
      send: async (value, sending) => {
        const answer = await change<{ revision: number } & Result>("PUT", path, { ...value, ...sending });
        published.current = !answer.ok && answer.why === "published";
        return answer;
      },
      onState: (next) => {
        now.current = next;
        setState(next);
        // Also when the page is gone by the time the answer comes.
        if (next.kind === "saved") forgetUnsaved(memberId, path);
      },
      onSaved: (value, result) => {
        // A saver that was given up leaves alone what the tab keeps by now.
        if (!made.dropped) saved.current?.(value, result);
        dispatchEvent(new CustomEvent(savedEvent, { detail: made }));
      },
    });
    return made;
  });
  useEffect(() => saver.setItself(itself), [saver, itself]);

  useEffect(() => {
    // A phone may never wake a page again that it put to sleep, so it saves as soon as it's out of sight.
    // Back in sight, it tries again: they may have signed in again in the other tab.
    const seen = () => void saver.leave();
    // Signing out throws it all away, and they were asked about that already.
    let thrownAway = false;
    const gone = () => void (thrownAway = true);
    const closing = (event: BeforeUnloadEvent) => {
      if (!thrownAway && (saver.unsaved || half.current)) event.preventDefault();
    };
    document.addEventListener("visibilitychange", seen);
    addEventListener("pagehide", seen);
    addEventListener("beforeunload", closing);
    addEventListener(signedOut, gone);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      removeEventListener("pagehide", seen);
      removeEventListener("beforeunload", closing);
      removeEventListener(signedOut, gone);
      // To another page of the site: the request goes on without this page.
      void saver.leave();
      if (saver.unsaved) leftBehind.set(key, saver);
    };
  }, [saver, key]);

  // What an earlier visit left behind. Read after the first drawing, because the server doesn't know about it.
  const [found, setFound] = useState<{ value: Value; revision: number }>();
  /** The same, known before the page is drawn with the offer. */
  const offered = useRef(false);
  const opened = useRef(current);
  useEffect(() => {
    const kept = findUnsaved<Value>(memberId, path);
    if (!kept) return;
    // It was saved after all, and only the answer got lost.
    if (JSON.stringify(kept.value) === JSON.stringify(opened.current)) return forgetUnsaved(memberId, path);
    offered.current = true;
    setFound(kept);
  }, [memberId, path]);
  // The save that arrived may be the one of what's on offer. Then the tab keeps nothing for this page any more, though
  // it can read differently from what the server has now: new rows got numbers, and titles were trimmed.
  useEffect(() => {
    // Right after the event, the saver that sent it clears what the tab kept.
    const landed = () =>
      queueMicrotask(() => {
        if (findUnsaved(memberId, path)) return;
        offered.current = false;
        setFound(undefined);
      });
    addEventListener(savedEvent, landed);
    return () => removeEventListener(savedEvent, landed);
  }, [memberId, path]);

  /** Sends what's waiting and waits for the answer. False when it didn't get saved. `itself`: not as if the button was pressed. */
  async function saveAll(by: "hand" | "itself" = "hand") {
    await (by === "hand" ? saver.saveNow() : saver.leave());
    for (let waited = 0; saver.unsaved && !published.current && waited < 100; waited++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (["problem", "retrying"].includes(now.current.kind)) break;
    }
    return !saver.unsaved;
  }

  return {
    state,
    saver,
    /** Tell it about every change, with everything on the page. False when it isn't taken, and the page must not show it. */
    change(value: Value) {
      // Typed before the page's script worked, and now there is older work on offer. That must not be replaced.
      if (offered.current) return false;
      keepUnsaved(memberId, path, { value, revision: saver.revision });
      saver.change(value);
      return true;
    },
    /**
     * Changes from an earlier visit that never got saved. The page asks what to do with them. `older`: the server got
     * something newer since then, also while the offer was on screen, so using them replaces that.
     */
    found: found && { value: found.value, older: found.revision < revision },
    saveAll,
    refusedAsPublished,
    /** Call this after "Use them" or "Throw away". */
    settled() {
      // What this page left behind earlier must not arrive after all.
      leftBehind.get(key)?.stop();
      leftBehind.delete(key);
      forgetUnsaved(memberId, path);
      offered.current = false;
      setFound(undefined);
    },
  };
}
