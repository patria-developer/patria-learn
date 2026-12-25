/** What only the browser knows, for a part that is also drawn on the server. */
import { useSyncExternalStore } from "react";
import { readLastLesson } from "#lib/last-lesson";

const never = () => () => {};

/** False on the server and until the page's script has taken over. */
export const useScript = () => useSyncExternalStore(never, () => true, () => false);

/** Also from another tab, and when Back shows a page the browser kept. */
const changes = (changed: () => void) => {
  addEventListener("storage", changed);
  addEventListener("pageshow", changed);
  return () => {
    removeEventListener("storage", changed);
    removeEventListener("pageshow", changed);
  };
};

/** The lesson of this course that the reader opened last, if the last one they opened is in it. */
export const useStoppedAt = (course: number) =>
  useSyncExternalStore(
    changes,
    () => {
      const last = readLastLesson();
      return last?.course === course ? last.lesson : undefined;
    },
    () => undefined,
  );
