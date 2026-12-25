"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "#lib/utils";
import { Button } from "#parts/button";

export type Answer = {
  /** What happened, in a sentence or two. */
  text: string;
  /** It didn't happen. */
  bad?: boolean;
  /** One thing to do next, such as taking it back. */
  act?: { label: string; run: () => void | Promise<void> };
};

type Answers = { say: (answer: Answer) => void; quiet: () => void };
type Held = Answers & { answer?: Answer; line: React.RefObject<HTMLDivElement | null> };
const Context = createContext<Held | null>(null);

/** Holds what the page answers after a press. Put it around whatever speaks and around the AnswerLine. */
export function Answers({ children }: { children: ReactNode }) {
  const [answer, setAnswer] = useState<Answer>();
  const line = useRef<HTMLDivElement>(null);
  const answers = useMemo<Answers>(
    () => ({
      say: (next) => {
        setAnswer(next);
        // A moment later: a dialog that closes first gives the focus back to the button that opened it.
        setTimeout(() => line.current?.focus({ preventScroll: true }), 300);
      },
      quiet: () => setAnswer(undefined),
    }),
    [],
  );
  return <Context value={{ ...answers, answer, line }}>{children}</Context>;
}

export function useAnswer(): Answers {
  const { say, quiet } = useContext(Context)!;
  return useMemo(() => ({ say, quiet }), [say, quiet]);
}

/**
 * Where the answer stands: at the top of the window while a long list scrolls, with the focus, so it is read and the
 * next Tab goes on from it. Nothing shows until there is something to say.
 */
export function AnswerLine() {
  const { answer, line } = useContext(Context)!;
  const [busy, setBusy] = useState(false);
  const act = answer?.act;
  return (
    <div ref={line} tabIndex={-1} className={cn("sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-background py-2.5 -outline-offset-2", !answer && "sr-only")}>
      <p role="status" className={cn("min-w-0 wrap-anywhere text-ui font-semibold", answer?.bad && "text-destructive")}>
        {answer?.text}
      </p>
      {act && (
        <Button
          size="sm"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await act.run();
            setBusy(false);
          }}
        >
          {act.label}
        </Button>
      )}
    </div>
  );
}
