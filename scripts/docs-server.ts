/**
 * Shows the docs folder as web pages: `bun run docs`.
 * The board and every doc are made from the Markdown on each request, so they are never out of date.
 * Only files inside docs/ are served.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { parseProgress, type Feature } from "./lib/progress";

const root = resolve(import.meta.dir, "..");
const docs = realpathSync.native(join(root, "docs"));
const colors = join(root, "packages/platform-kit/src/styles/tokens.css");

const pages: [path: string, name: string][] = [
  ["/", "Progress"],
  ["/product.md", "Product"],
  ["/architecture.md", "Architecture"],
  ["/design.md", "Design"],
  ["/decisions/", "Decisions"],
  ["/next-release/", "Next release"],
  ["/changes.md", "Changes"],
  ["/planning/", "Planning"],
];

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** One line of Markdown without its surrounding paragraph. */
const inline = (text: string) => Bun.markdown.html(escape(text)).replace(/^<p>|<\/p>\s*$/g, "");

function card(feature: Feature, milestone: string) {
  const label = feature.state === "done" ? "Proof" : "Next";
  return `<li class="card"><p class="id">${feature.id}<span>${escape(milestone)}</span></p><h3>${inline(feature.title)}</h3>${
    feature.detail ? `<p class="detail"><b>${label}:</b> ${inline(feature.detail)}</p>` : ""
  }</li>`;
}

function board() {
  const { milestones, problems } = parseProgress(readFileSync(join(docs, "progress.md"), "utf8"));
  const all = milestones.flatMap((m) => m.features.map((f) => ({ f, m: `${m.id} ${m.name}` })));
  const column = (name: string, state: Feature["state"], empty: string) => {
    const items = all.filter(({ f }) => f.state === state);
    return `<section class="${state}"><h2>${name} <span>${items.length}</span></h2>${
      items.length ? `<ul>${items.map(({ f, m }) => card(f, m)).join("")}</ul>` : `<p class="none">${empty}</p>`
    }</section>`;
  };
  const bars = milestones.map((m) => {
    const done = m.features.filter((f) => f.state === "done").length;
    return `<li><b>${m.id}. ${escape(m.name)}</b><progress max="${m.features.length}" value="${done}" aria-label="${m.id}"></progress><span>${done} of ${m.features.length}</span></li>`;
  });
  const wrong = problems.length
    ? `<div class="wrong" role="alert"><b>progress.md needs a fix</b><ul>${problems.map((p) => `<li>${escape(p)}</li>`).join("")}</ul></div>`
    : "";
  return page(
    "Progress",
    "/",
    `<h1>Progress</h1>${wrong}<ul class="bars">${bars.join("")}</ul><div class="board">${column(
      "To do", "todo", "Nothing left to start.")}${column("Doing", "doing", "Nothing is being built right now.")}${column(
      "Done", "done", "Nothing is done yet.")}</div>`,
  );
}

function folder(dir: string, path: string) {
  const files = readdirSync(dir).filter((name) => /\.(md|html)$/.test(name) && name !== "README.md").sort();
  const title = (name: string) => /^# (.+)$|<title>(.+)<\/title>/m.exec(readFileSync(join(dir, name), "utf8"))?.slice(1).find(Boolean) ?? name;
  const name = pages.find(([p]) => p === path)?.[1] ?? path;
  const readme = join(dir, "README.md");
  const list = files.length
    ? `<ul class="files">${files.map((f) => `<li><a href="${path}${f}">${inline(title(f))}</a></li>`).join("")}</ul>`
    : `<p class="none">Nothing here yet.</p>`;
  return page(name, path, existsSync(readme) ? `${markdown(readme)}<h2>In this folder</h2>${list}` : `<h1>${escape(name)}</h1>${list}`);
}

const markdown = (file: string) => Bun.markdown.html(readFileSync(file, "utf8")).replaceAll("<table>", '<div class="scroll"><table>').replaceAll("</table>", "</table></div>");

function page(title: string, path: string, body: string, status = 200) {
  const nav = pages
    .map(([href, name]) => {
      const here = href === path || (href !== "/" && href.endsWith("/") && path.startsWith(href));
      return `<a href="${href}"${here ? ' aria-current="page"' : ""}>${name}</a>`;
    })
    .join("");
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} · Patria Learn docs</title><style>${readFileSync(colors, "utf8")}${style}</style></head><body><nav aria-label="Docs">${nav}</nav><main>${body}</main></body></html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        // The docs need no scripts, so one that slips into the Markdown doesn't run.
        "content-security-policy": "script-src 'none'",
      },
    },
  );
}

const style = `
* { box-sizing: border-box; }
body { margin: 0; background: var(--background); color: var(--foreground); font: 16px/1.6 "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif; }
nav { display: flex; flex-wrap: wrap; gap: 4px; padding: 12px 24px; border-bottom: 1px solid var(--border); background: var(--card); }
nav a { padding: 6px 12px; border-radius: var(--radius); color: var(--muted-foreground); text-decoration: none; font-weight: 600; font-size: 15px; }
nav a:hover { background: var(--muted); color: var(--foreground); }
nav a[aria-current] { background: var(--accent); color: var(--accent-foreground); }
:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
main { max-width: 1240px; margin: 0 auto; padding: 32px 24px 96px; }
h1, h2, h3 { line-height: 1.2; letter-spacing: -0.02em; margin: 1.6em 0 0.5em; }
h1 { font-size: 36px; margin-top: 0; }
h2 { font-size: 23px; } h3 { font-size: 17px; }
main > p, main > ul, main > ol { max-width: 72ch; }
main > ul:not([class]) li, main > ol li { margin: 4px 0; }
a { color: inherit; text-underline-offset: 3px; }
code { font: 0.88em ui-monospace, Consolas, monospace; background: var(--muted); padding: 2px 5px; border-radius: 5px; overflow-wrap: anywhere; }
pre { background: var(--code); color: var(--code-foreground); padding: 14px 16px; border-radius: var(--radius); overflow-x: auto; }
pre code { background: none; padding: 0; overflow-wrap: normal; }
.scroll { overflow-x: auto; max-width: 960px; }
table { border-collapse: collapse; width: 100%; font-size: 15px; }
th, td { text-align: left; vertical-align: top; padding: 9px 14px 9px 0; border-bottom: 1px solid var(--border); min-width: 110px; }
th { color: var(--muted-foreground); }
.bars { list-style: none; padding: 0; margin: 0 0 32px; max-width: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px; font-size: 15px; }
.bars b, .bars span { display: block; } .bars span { color: var(--muted-foreground); font-size: 14px; }
progress { appearance: none; width: 100%; height: 8px; border: 0; border-radius: 9px; overflow: hidden; background: var(--input); }
progress::-webkit-progress-bar { background: var(--input); } progress::-webkit-progress-value { background: var(--primary); } progress::-moz-progress-bar { background: var(--primary); }
.board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; align-items: start; }
.board section { background: var(--muted); border-radius: 14px; padding: 16px; }
.board h2 { font-size: 18px; margin: 0 0 12px; } .board h2 span { color: var(--muted-foreground); font-weight: 500; }
.board ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.card { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 12px 14px; }
.doing .card { border-color: var(--primary); border-radius: var(--radius-leaf); }
.card h3 { margin: 2px 0 0; font-size: 16px; } .card p { margin: 0; }
.id { font-weight: 700; font-size: 14px; } .id span { font-weight: 400; color: var(--muted-foreground); margin-left: 8px; }
.card .detail { margin-top: 8px; font-size: 14.5px; line-height: 1.5; color: var(--muted-foreground); overflow-wrap: anywhere; } .detail b { color: var(--foreground); }
.none { color: var(--muted-foreground); margin: 0; }
.files { padding-left: 20px; } .files li { margin: 6px 0; }
.wrong { border: 1px solid var(--destructive); color: var(--destructive); border-radius: var(--radius); padding: 14px 18px; margin-bottom: 24px; } .wrong ul { margin: 6px 0 0; }
@media (max-width: 820px) { .board { grid-template-columns: minmax(0, 1fr); } .doing { order: -1; } nav { padding: 10px 12px; } main { padding: 24px 16px 72px; } h1 { font-size: 30px; } }
`;

const missing = () => page("Not found", "", `<h1>This page isn't in the docs</h1><p>Pick one from the menu above.</p>`, 404);

function respond(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Read only", { status: 405 });
  let path: string;
  try {
    path = decodeURIComponent(new URL(request.url).pathname);
  } catch {
    return missing();
  }
  if (path === "/" || path === "/progress.md") return board();

  const wanted = resolve(docs, `.${path}`);
  if (!existsSync(wanted)) return missing();
  // The real path, so neither ".." nor a link inside docs/ can lead out of it. Hidden files stay hidden,
  // also under the short name Windows gives them (ENV~1).
  const file = realpathSync.native(wanted);
  const inside = relative(docs, file).split(sep);
  if (inside.some((part) => part.startsWith(".") || resolve(part) === part)) return missing();
  if (statSync(file).isDirectory()) {
    return path.endsWith("/") ? folder(file, inside.length ? `/${inside.join("/")}/` : "/") : Response.redirect(`/${inside.join("/")}/`, 302);
  }
  if (!file.endsWith(".md")) return new Response(Bun.file(file));
  const text = markdown(file);
  return page(/<h1>(.*?)<\/h1>/.exec(text)?.[1]?.replace(/<[^>]+>/g, "") ?? path, path, text);
}

const server = Bun.serve({ hostname: "127.0.0.1", port: Number(process.env.DOCS_PORT ?? 4180), fetch: respond, development: false });
console.log(`Docs are at ${server.url}`);
