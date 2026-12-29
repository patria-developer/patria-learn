type Asked = { q?: string; course?: number; bookmarks?: boolean; more?: number };

/** The page of notes: the search, one course, only bookmarks, and how many steps are shown. Only what isn't the usual. */
export function notesPath({ q = "", course, bookmarks = false, more = 1 }: Asked = {}) {
  const asked = new URLSearchParams(kept({ q, course, bookmarks }));
  if (more > 1) asked.set("more", String(more));
  return `/my-learning/notes${asked.size ? `?${asked}` : ""}`;
}

/** The same without the steps, as a form keeps it. */
export const kept = ({ q, course, bookmarks }: Omit<Asked, "more">): Record<string, string> => ({
  ...(q && { q }),
  ...(course && { course: String(course) }),
  ...(bookmarks && { only: "bookmarks" }),
});

/** The links between the two pages of My learning. */
export const learningPages = (here: "courses" | "notes") => [
  { label: "Courses", href: "/my-learning", current: here === "courses" },
  { label: "Notes", href: "/my-learning/notes", current: here === "notes" },
];
