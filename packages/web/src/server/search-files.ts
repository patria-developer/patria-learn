/** What robots.txt and sitemap.xml say. */

/** The most addresses one sitemap may list. */
export const mostAddresses = 50_000;

/**
 * Everything is allowed, also while search engines should stay out: a robot that may not open a page never reads its
 * "noindex", and some apps then show no preview.
 */
export function robotsTxt(site: string, open: boolean) {
  return `User-agent: *\nAllow: /\n${open ? `\nSitemap: ${new URL("/sitemap.xml", site).href}\n` : ""}`;
}

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sitemapXml(site: string, paths: string[]) {
  const urls = paths.map((path) => `<url><loc>${escaped(new URL(path, site).href)}</loc></url>\n`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("")}</urlset>\n`;
}

/** Asked on each visit, so opening the site to search engines shows at once, also through Cloudflare. */
export const answer = (body: string, type: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-cache" } });
