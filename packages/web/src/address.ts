/**
 * The addresses of the site's pages. The number finds the page, and the words after it are only there to read,
 * so a link keeps working after a rename and when its end got cut off. docs/decisions/009-addresses.md
 */
type Named = { id: number; title: string };

const words = (title: string) =>
  title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .replace(/-$/, "");
/** "12-intro-to-git". Only the number when the title has no Latin letters. */
const segment = ({ id, title }: Named) => [id, words(title)].filter(Boolean).join("-");

export const coursePath = (course: Named) => `/courses/${segment(course)}`;
export const lessonPath = (course: Named, lesson: Named) => `${coursePath(course)}/${segment(lesson)}`;

/** The number at the start of a part of an address, or undefined when it can't be one of ours. */
export function idFrom(part: string | undefined): number | undefined {
  const id = Number(/^([1-9]\d{0,9})(?:-|$)/.exec(part ?? "")?.[1]);
  // The largest number the database can hold in an id.
  return id <= 2_147_483_647 ? id : undefined;
}

/** The catalog, with only what isn't the default in its address. */
export function catalogPath({ topic, q, page = 1 }: { topic?: number; q?: string; page?: number } = {}) {
  const query = new URLSearchParams();
  if (topic) query.set("topic", String(topic));
  if (q) query.set("q", q);
  if (page > 1) query.set("page", String(page));
  return query.size ? `/?${query}` : "/";
}
