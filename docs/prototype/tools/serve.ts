/**
 * Shows only this prototype folder as web pages, for sharing it outside this computer:
 * `bun docs/prototype/tools/serve.ts` listens on 127.0.0.1:4181.
 * It serves pages, styles, scripts, pictures and fonts, and nothing else: no tools, no measurements, no saved sign-ins.
 */
import { realpathSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const root = realpathSync.native(resolve(import.meta.dir, ".."));
const kinds: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};
const port = Number(process.env.PORT ?? 4181);

Bun.serve({
  hostname: "127.0.0.1",
  port,
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/") return Response.redirect("/index.html", 302);
    let path: string;
    try {
      // The tools ask for /prototype/…, the address the docs server uses: both lead to the same files.
      path = decodeURIComponent(url.pathname).replace(/^\/prototype(?=\/)/, "");
    } catch {
      return new Response("Not found", { status: 404 });
    }
    const file = resolve(join(root, path));
    const kind = kinds[extname(file).toLowerCase()];
    const inside = file.startsWith(root + sep) && !path.split("/").some((part) => part.startsWith(".") || part === "tools");
    if (!kind || !inside) return new Response("Not found", { status: 404 });
    try {
      if (!statSync(file).isFile() || !realpathSync.native(file).startsWith(root + sep)) throw new Error("not a file here");
    } catch {
      return new Response("Not found", { status: 404 });
    }
    // Search engines are asked to leave these pages out.
    return new Response(Bun.file(file), { headers: { "content-type": kind, "x-robots-tag": "noindex, nofollow", "cache-control": "no-cache" } });
  },
});
console.log(`Prototype pages at http://127.0.0.1:${port}/directions.html`);
