/** What may go into an address. Used by the editors when asking, and by the reader views when showing. */
function parse(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  try {
    return new URL(value.trim());
  } catch {
    return null;
  }
}

export const safeLink = (value: unknown) => {
  const url = parse(value);
  return url && ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
};

export const safeImage = (value: unknown) => {
  const url = parse(value);
  return url && ["http:", "https:"].includes(url.protocol) ? url.href : null;
};
