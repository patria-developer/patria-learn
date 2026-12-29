/** Links that a member types about themselves. */
import { cleanLine } from "./text";

/**
 * The address on the web that someone meant, or undefined when it isn't one. "github.com/rina" gets the "https://" people
 * leave out. Nothing else may be in front, such as "javascript:", and no name and password either: they can make one site
 * look like another.
 */
export function webAddress(typed: string) {
  const text = cleanLine(typed);
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return undefined;
    return /[^.]\.[^.]/.test(url.hostname) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** The same address, shorter to read. */
export const shownAddress = (address: string) => address.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
