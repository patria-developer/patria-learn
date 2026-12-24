"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { buttonClasses } from "#lib/button-classes";
import { chooseMode, showRememberedMode } from "#lib/page-mode";
import { IconButton } from "#parts/button";

function watch(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  // The choice was made in another tab.
  addEventListener("storage", showRememberedMode);
  return () => {
    observer.disconnect();
    removeEventListener("storage", showRememberedMode);
  };
}
const isDark = () => document.documentElement.classList.contains("dark");

/** Switches the whole page between light and dark, and the browser remembers it. */
export function ModeSwitch() {
  // The server can't know the mode. Until the page's code runs there is only the room for the button.
  const dark = useSyncExternalStore(watch, isDark, () => null);
  // For a page that is made in the browser: see ModeHead.
  useLayoutEffect(showRememberedMode, []);
  if (dark === null) return <span aria-hidden="true" className={buttonClasses({ variant: "ghost", size: "sm", square: true })} />;
  return (
    <IconButton
      size="sm"
      label={dark ? "Switch to light" : "Switch to dark"}
      icon={dark ? "sun" : "moon"}
      onClick={() => chooseMode(dark ? "light" : "dark")}
    />
  );
}
