/** The admin page's address: the search, the order, and how many steps of each list are shown. Only what isn't the usual. */
export function adminPath({ q = "", sort = "newest", more = 1, off = 1 }: { q?: string; sort?: string; more?: number; off?: number } = {}) {
  const asked = new URLSearchParams();
  if (q) asked.set("q", q);
  if (sort !== "newest") asked.set("sort", sort);
  if (more > 1) asked.set("more", String(more));
  if (off > 1) asked.set("off", String(off));
  return `/admin${asked.size ? `?${asked}` : ""}`;
}

/** The page about mentors: the search for a member, and how many steps of each list are shown. */
export function mentorsPath({ q = "", more = 1, waiting = 1 }: { q?: string; more?: number; waiting?: number } = {}) {
  const asked = new URLSearchParams();
  if (q) asked.set("q", q);
  if (more > 1) asked.set("more", String(more));
  if (waiting > 1) asked.set("waiting", String(waiting));
  return `/admin/mentors${asked.size ? `?${asked}` : ""}`;
}

/** The links between the two pages for admins. The number says that somebody waits, on either of them. */
export const adminPages = (here: "courses" | "mentors", waiting: number) => [
  { label: "Courses and topics", href: "/admin", current: here === "courses" },
  { label: waiting ? `Mentors, ${waiting} waiting` : "Mentors", href: "/admin/mentors", current: here === "mentors" },
];
