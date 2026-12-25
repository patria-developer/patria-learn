"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "#lib/icons";
import { announceDelay, type SaveStateKind } from "#lib/save-announce";
import { cn } from "#lib/utils";

export type SaveStateProps = {
  state: SaveStateKind;
  /** Nothing saves by itself here, so a screen reader is told about "unsaved" too. */
  byButton?: boolean;
  /** The words. Text only: a screen reader may be given them a second time. */
  children: ReactNode;
};

const signs: Record<SaveStateKind, IconName> = { saved: "check", saving: "saving", unsaved: "unsaved", problem: "problem" };

export function SaveState({ state, byButton, children }: SaveStateProps) {
  // Which state has been handed to the live region. What is there when the page opens isn't news.
  const [spoken, setSpoken] = useState<SaveStateKind | null>(null);
  const changed = useRef(false);
  const first = useRef(state);
  const lastSaved = useRef<number | null>(null);

  useEffect(() => {
    if (state !== first.current) changed.current = true;
    setSpoken(null);
    if (!changed.current) return;
    const delay = announceDelay(state, Date.now(), lastSaved.current, byButton);
    if (delay === null) return;
    const timer = setTimeout(() => {
      // After a problem, the next "saved" is news straight away.
      lastSaved.current = state === "saved" ? Date.now() : null;
      setSpoken(state);
    }, delay);
    return () => clearTimeout(timer);
  }, [state, byButton]);

  const live = spoken === state;
  return (
    <div className={cn("flex min-w-0 items-center gap-2 text-meta font-semibold", state === "problem" ? "text-destructive" : "text-muted-foreground")}>
      <span aria-hidden="true" className={cn("flex shrink-0", state === "saving" && "animate-spin")}>
        <Icon name={signs[state]} />
      </span>
      {/* Seen here, read from one of the two copies below: only the second one is announced. */}
      <span aria-hidden="true" className="min-w-0">
        {children}
      </span>
      {!live && <span className="sr-only">{children}</span>}
      <span role="status" className="sr-only">
        {live ? children : null}
      </span>
    </div>
  );
}
