"use client";

import { useStarted } from "#lib/early";
import { Button } from "#parts/button";

/** The browser's Back, for a page somebody landed on by mistake. Nothing when this is the first page in the tab. */
export function BackButton({ children = "Back" }: { children?: string }) {
  const started = useStarted();
  if (!started || history.length < 2) return null;
  return <Button onClick={() => history.back()}>{children}</Button>;
}
