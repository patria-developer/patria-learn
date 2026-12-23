"use client";

import { createContext, useContext } from "react";

export type Mode = "light" | "dark";

export const ModeContext = createContext<{ mode: Mode; container: HTMLElement | null } | null>(null);

/** Where dialogs, menus, selects and toasts open: inside the ModeScope around them, or the body. */
export function usePortalContainer(): HTMLElement | null | undefined {
  const scope = useContext(ModeContext);
  return scope ? scope.container : undefined;
}

/** The mode forced around this part, or null when it follows the device. */
export function useForcedMode(): Mode | null {
  return useContext(ModeContext)?.mode ?? null;
}
