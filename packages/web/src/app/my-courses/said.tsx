"use client";

import { DoneNote } from "@patria/platform-kit/parts/done-note";
import { useEffect, useState } from "react";
import { saidKey } from "./words";

/** What the page before did, said once: that a course was deleted. */
export function Said() {
  const [said, setSaid] = useState<string>();
  useEffect(() => {
    try {
      const text = sessionStorage.getItem(saidKey);
      if (!text) return;
      sessionStorage.removeItem(saidKey);
      setSaid(text);
    } catch {}
  }, []);
  return <DoneNote text={said} />;
}
