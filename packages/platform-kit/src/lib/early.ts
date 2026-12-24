"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * On a slow phone a page can be seen a few seconds before its script works. What is typed by then is in the field and
 * nowhere else, and the next drawing wipes it. So the field hands it over as if it was typed now. Such a field needs
 * `autoComplete="off"`: what the browser itself puts back on a reload would look the same.
 */
export function useTypedEarly(id: string, value: string | undefined, onValue: ((value: string) => void) | undefined) {
  const now = useRef({ value, onValue });
  useLayoutEffect(() => {
    now.current = { value, onValue };
  });
  const [start] = useState(() => ({ value, look: lookAt(id, value) }));
  const early = useRef<string>(undefined);
  useLayoutEffect(() => {
    const { value, look } = start;
    // Another field can have taken this one's place.
    if (!look || value === undefined || find(id) !== look.field) return;
    const { field } = look;
    early.current = field.value === value ? look.value : field.value;
    if (field.value === early.current) return;
    // Back in the field at once: the next letter can come before the hand-over, and has to land where the cursor was.
    field.value = early.current;
    if (document.activeElement === field && look.from !== null) field.setSelectionRange(look.from, look.to);
  }, [id, start]);
  useEffect(() => {
    const typed = early.current;
    if (typed === undefined || typed === start.value) return;
    // After the effects of the page around it, which look for what an earlier visit left behind.
    const timer = setTimeout(() => {
      if (now.current.value === start.value && !start.look?.field.readOnly) now.current.onValue?.(typed);
    });
    return () => clearTimeout(timer);
  }, [start]);
}

type Field = HTMLInputElement | HTMLTextAreaElement;
type Look = { field: Field; value: string; from: number | null; to: number | null };
/** React puts the old text back into a textarea while it starts, and can then start again. So this is kept outside of it. */
const looks = new WeakMap<Field, Look>();

/** Nothing on the server, nor for a field that isn't on the page yet. */
const find = (id: string) => (typeof document === "undefined" ? null : (document.getElementById(id) as Field | null));

/** What a field held before React changed it. */
function lookAt(id: string, value: string | undefined) {
  const field = find(id);
  if (!field) return undefined;
  if (!looks.has(field) || field.value !== value) looks.set(field, { field, value: field.value, from: field.selectionStart, to: field.selectionEnd });
  return looks.get(field);
}

const never = () => () => {};

/** False on the server and until the page's script works. */
export const useStarted = () => useSyncExternalStore(never, () => true, () => false);
