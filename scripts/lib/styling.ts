/**
 * The rule: the kit holds all styling (docs/decisions/002-kit-holds-all-styling.md).
 * The site only puts kit parts together, and the kit never loads data or depends on the site.
 */
import { parseSync } from "oxc-parser";

type Node = { type: string; start: number; [key: string]: unknown };

const color = /(?:^|[\s(:,;"'])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|light-dark)\(/i;
const allowedTags = new Set(["html", "body"]);
const drawsFrom = /^(@patria\/platform-kit(\/|$)|next(\/|$)|react$|\.|@\/)/;
const fix = "Use a part from the kit, or add one there first";

export function siteProblems(file: string, source: string): string[] {
  if (/\.(css|scss|sass|less|styl)$/i.test(file)) return [`${file} is a style sheet. All styling lives in packages/platform-kit`];
  if (!/\.[cm]?[jt]sx?$/.test(file)) return [];
  return walkFile(file, source, (node, say, from) => {
    if (node.type === "ImportDeclaration" || node.type === "ImportExpression") {
      const path = text(node.source);
      if (/\.(css|scss|sass|less|styl)$/i.test(path) && path !== "@patria/platform-kit/styles.css") say(`loads the style sheet ${path}`);
      if (/^(next\/font|@fontsource|@next\/font)/.test(path)) say("loads a font. Fonts live in packages/platform-kit");
    }
    if (node.type === "JSXOpeningElement") {
      let name = node.name as Node;
      const plain = name.type === "JSXIdentifier";
      while (name.type === "JSXMemberExpression") name = name.object as Node;
      const tag = String(name.name);
      if (plain && /^[a-z]/.test(tag)) {
        if (!allowedTags.has(tag)) say(`uses a plain <${tag}>. ${fix}`);
      } else {
        const path = from.get(tag);
        if (path && !drawsFrom.test(path)) say(`shows <${tag}> from ${path}. ${fix}`);
      }
    }
    if (node.type === "JSXAttribute") {
      const name = String((node.name as Node).name);
      if (/^(className|class|style|css|dangerouslySetInnerHTML)$/.test(name)) say(`sets ${name}. ${fix}`);
    }
    if (node.type === "Property" || node.type === "AssignmentExpression") {
      const target = (node.type === "Property" ? node.key : (node.left as Node).property) as Node | undefined;
      const name = target?.name ?? target?.value;
      const value = (node.type === "Property" ? node.value : node.right) as Node;
      // { style: "percent" } is a number format, not a look.
      const looks = name === "style" ? value.type !== "Literal" : name === "className" || name === "dangerouslySetInnerHTML";
      if (looks && !insidePattern(node)) say(`sets ${name}. ${fix}`);
    }
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      const name = callee.name ?? (callee.property as Node | undefined)?.name;
      const first = (node.arguments as Node[])[0];
      if (/^(createElement|jsxs?|jsxDEV)$/.test(String(name)) && first?.type === "Literal") say(`makes a plain <${first.value}>. ${fix}`);
    }
    if ((node.type === "Literal" && typeof node.value === "string" && color.test(node.value)) ||
        (node.type === "TemplateElement" && color.test(String((node.value as { raw: string }).raw)))) {
      say("has a color code. Colors live in packages/platform-kit/src/styles/tokens.css");
    }
  });
}

export function kitProblems(file: string, source: string): string[] {
  if (!/\.[cm]?[jt]sx?$/.test(file) || /\.test\.[jt]sx?$/.test(file)) return [];
  return walkFile(file, source, (node, say) => {
    if (/^(Import|ExportNamed|ExportAll)/.test(node.type) && node.source) {
      const path = text(node.source);
      if (/^@patria\/(?!platform-kit)|(^|\/)web\//.test(path)) say(`uses ${path}. The kit never depends on the site`);
      else if (/^next(\/|$)/.test(path) && path !== "next/link") say(`uses ${path}. The kit takes only next/link from Next`);
      else if (/^(node:|pg$|drizzle-orm|aws4fetch|better-auth)/.test(path)) say(`uses ${path}. The kit never loads data`);
    }
    if (node.type === "CallExpression" && (node.callee as Node).name === "fetch") say("calls fetch. The kit never loads data");
    if (node.type === "NewExpression" && /^(XMLHttpRequest|WebSocket|EventSource)$/.test(String((node.callee as Node).name))) {
      say("opens a connection. The kit never loads data");
    }
    if (node.type === "ExpressionStatement" && node.directive === "use server") say("runs on the server. The kit never loads data");
  });
}

const text = (node: unknown) => String((node as Node | undefined)?.value ?? "");
const patterns = new WeakSet<object>();
/** `const { className } = props` reads a value. It doesn't set one. */
const insidePattern = (node: Node) => patterns.has(node);

function walkFile(file: string, source: string, visit: (node: Node, say: (problem: string) => void, from: Map<string, string>) => void) {
  const { program, errors } = parseSync(file, source);
  if (errors.length) return [`${file} can't be read: ${errors[0]!.message}`];
  const problems: string[] = [];
  const from = new Map<string, string>();
  for (const node of program.body as unknown as Node[]) {
    if (node.type !== "ImportDeclaration") continue;
    for (const item of node.specifiers as Node[]) from.set(String((item.local as Node).name), text(node.source));
  }
  const walk = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== "object") return;
    const node = value as Node;
    if (typeof node.type === "string") {
      if (node.type === "ObjectPattern") (node.properties as object[]).forEach((item) => patterns.add(item));
      visit(node, (problem) => problems.push(`${file}:${source.slice(0, node.start).split("\n").length} ${problem}`), from);
    }
    for (const [key, child] of Object.entries(node)) if (key !== "parent") walk(child);
  };
  walk(program);
  return [...new Set(problems)];
}
