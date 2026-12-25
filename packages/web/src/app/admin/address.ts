/** The admin page's address: the search, the order, and how many steps of each list are shown. Only what isn't the usual. */
export function adminPath({ q = "", sort = "newest", more = 1, off = 1 }: { q?: string; sort?: string; more?: number; off?: number } = {}) {
  const asked = new URLSearchParams();
  if (q) asked.set("q", q);
  if (sort !== "newest") asked.set("sort", sort);
  if (more > 1) asked.set("more", String(more));
  if (off > 1) asked.set("off", String(off));
  return `/admin${asked.size ? `?${asked}` : ""}`;
}
