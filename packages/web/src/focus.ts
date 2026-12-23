/**
 * Moves the focus to what comes next, when what had it is gone from the screen. It waits a moment, because a dialog that
 * closes gives the focus back to where it came from, and what comes next may not be drawn yet.
 */
export function focusSoon(find: () => HTMLElement | null | undefined) {
  setTimeout(() => {
    const target = find();
    if (!target) return;
    // A heading only takes the focus when told that it may.
    if (!target.matches("a, button, input, textarea")) target.tabIndex = -1;
    target.focus();
  }, 300);
}
