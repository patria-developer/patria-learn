/**
 * The rule for a link whose words are an address. The lesson page then shows the words without the link,
 * and the editor tells the author.
 */

const scheme = /^(https?:\/\/|www\.)/i;
/** Endings that make a bare word such as `github.com` an address. `Node.js` isn't one. */
const bare = /^([\p{L}\p{N}-]+\.)+(com|org|net|io|dev|app|ai|co|me|info|edu|gov|id|xyz|site|online|uk|us|de|jp|cn|ru|in)([/?#:]\S*)?$/iu;
const hostOf = (address: string) => {
  try {
    return new URL(scheme.test(address) && !/^www\./i.test(address) ? address : `https://${address}`).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
};

/**
 * Whether the words name another site than the one they lead to, as `https://github.com` leading to evil.example does.
 * With `bareNames: false` only a written-out address counts, one that starts with `http` or `www.`: "ASP.NET" and
 * "Socket.IO" look like a site and are names. That is for words that always have the real site next to them.
 */
export function misleads(words: string, href: string, { bareNames = true } = {}) {
  const url = new URL(href);
  const host = url.protocol === "mailto:" ? url.pathname.split("@").pop()!.toLowerCase() : url.hostname.replace(/^www\./, "");
  // Characters nobody sees could hide an address from this check.
  const seen = words.replace(/\p{Cf}/gu, "").trim();
  const named = seen.split(/[\s<>()[\]"'`,;]+/).map((word) => word.replace(/[.:!?]+$/, "")).filter((word) => scheme.test(word) || (bareNames && word === seen.replace(/[.:!?]+$/, "") && (bare.test(word) || bare.test(word.split("@").pop()!))));
  return named.some((word) => {
    const said = hostOf(scheme.test(word) ? word : word.split("@").pop()!);
    // A part of the named site, such as docs.github.com for github.com, is still that site.
    return said !== undefined && host !== said && !host.endsWith(`.${said}`);
  });
}
