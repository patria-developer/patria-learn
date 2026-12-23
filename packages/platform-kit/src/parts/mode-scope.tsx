"use client";

import { useState, type ReactNode } from "react";
import { ModeContext, type Mode } from "#lib/mode";

export type { Mode };

/** Forces light or dark for one part of a page, and for everything that opens from inside it. */
export function ModeScope({ mode, children }: { mode: Mode; children: ReactNode }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div className={`${mode} bg-background text-foreground`}>
      <ModeContext value={{ mode, container }}>{children}</ModeContext>
      <div ref={setContainer} />
    </div>
  );
}
