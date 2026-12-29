/** Why a course wasn't saved or removed, or a lesson not marked or bookmarked, in words. */
import type { Changed } from "../../change";

export type Why = Extract<Changed<object>, { ok: false }>["why"];

const refused = (gone: string) => (why: Why) => {
  if (why === "signed-out") return "You're signed out. Sign in again, then try again.";
  if (why === "gone") return gone;
  if (why === "offline") return "No answer from the site. Check your connection and try again.";
  return "That didn't work. Reload the page and try again.";
};
export const saveRefused = refused("This course isn't published any more.");
export const lessonRefused = refused("This lesson isn't published any more.");
