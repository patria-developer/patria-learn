/**
 * The rule: the kit holds all styling (docs/decisions/002-kit-holds-all-styling.md).
 * The site only puts kit parts together, and the kit never loads data or depends on the site.
 */
import { parseSync } from "oxc-parser";

type Node = { type: string; start: number; [key: string]: unknown };

const namedColors =
  "aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgray|darkgreen|darkgrey|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategray|darkslategrey|darkturquoise|darkviolet|deeppink|deepskyblue|dimgray|dimgrey|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gray|green|greenyellow|grey|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgray|lightgreen|lightgrey|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategray|lightslategrey|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategray|slategrey|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen";
/** `\0` stands for a `${...}` in a template. */
const hex = /(?<![^\s,(])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\0*(?![^\s,);!])/gi;
const colorCall = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|light-dark)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi;
/** What may stand next to a color in a CSS value: a size or a CSS word. */
const cssToken = new RegExp(
  String.raw`^(?:COLOR|[-+]?(?:\d*\.)?\d+(?:px|r?em|%|vh|vw|ch|pt|deg|turn)?|\0(?:px|r?em|%|deg)|solid|dashed|dotted|double|groove|ridge|none|inset|outset|transparent|currentcolor|inherit|to|at|in|top|bottom|left|right|center|circle|ellipse|srgb|${namedColors})$`,
  "i",
);

/** The whole string is a color, or a CSS value with a color in it. A sentence that mentions one isn't. */
function isColor(value: string) {
  const tokens = value
    .replace(colorCall, " COLOR ")
    .replace(hex, " COLOR ")
    .replace(/var\([^()]*\)/gi, " 0 ")
    .replace(/(?:repeating-)?(?:linear|radial|conic)-gradient\(|!important|[(),;/]/gi, " ")
    .split(/\s+/)
    .filter(Boolean);
  return tokens.includes("COLOR") && tokens.every((token) => cssToken.test(token));
}

const allowedTags = new Set(["html", "body", "title"]);
const drawsFrom = /^(@patria\/platform-kit(\/|$)|next(\/|$)|react$|\.|@\/)/;
const fix = "Use a part from the kit, or add one there first";
const styleSheet = /\.(css|pcss|scss|sass|less|styl)$/i;
/** Ways to change the look of an element by hand. */
const domLooks = /^(classList|innerHTML|outerHTML|insertAdjacentHTML|cssText)$/;
const makesElement = /^(createElement|jsxs?|jsxDEV)$/;

export function siteProblems(file: string, source: string): string[] {
  if (styleSheet.test(file)) return [`${file} is a style sheet. All styling lives in packages/platform-kit`];
  if (/\.mdx$/i.test(file)) return [`${file} is an .mdx file, which can hold HTML and styles this check can't see. Write the page as a .tsx file with kit parts`];
  if (!/\.[cm]?[jt]sx?$/.test(file)) return [];
  const linked = new WeakSet<Node>();
  return walkFile(file, source, (node, say, { from, parents, stringOf, keyName, inJsx }) => {
    if (node.type === "ImportDeclaration" || node.type === "ImportExpression") {
      const path = text(node.source);
      const plain = path.split("?")[0]!;
      if (styleSheet.test(plain) && path !== "@patria/platform-kit/styles.css") say(`loads the style sheet ${path}. Take the import out and use a part from the kit`);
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
        // const Box = "section"; <Box> is a plain <section>.
        const element = plain && !path ? stringOf(node.name as Node) : undefined;
        if (element && !allowedTags.has(element)) say(`uses a plain <${element}>. ${fix}`);
      }
    }
    if (node.type === "JSXAttribute") {
      const name = String((node.name as Node).name);
      if (/^(className|class|style|css|dangerouslySetInnerHTML)$/.test(name)) say(`sets ${name}. ${fix}`);
      if (name === "href") everyNode(node.value, (child) => linked.add(child));
    }
    if (node.type === "Property") {
      const name = keyName(node.key, node.computed);
      const value = node.value as Node;
      if (name === "href") everyNode(value, (child) => linked.add(child));
      // { style: z.enum(…) } or a column called style isn't a look. It is one when the object reaches an element.
      const looks = name === "style" ? value.type !== "Literal" && inJsx(parents) : name === "className" || name === "dangerouslySetInnerHTML";
      if (looks && !insidePattern(node)) say(`sets ${name}. ${fix}`);
    }
    if (node.type === "AssignmentExpression") {
      const left = node.left as Node;
      const right = node.right as Node;
      const name = left.type === "MemberExpression" ? keyName(left.property, left.computed) : undefined;
      if (name === "className" || name === "dangerouslySetInnerHTML") say(`sets ${name}. ${fix}`);
      if (name === "style") {
        const css = right.type === "ObjectExpression" || String(stringOf(right)).includes(":");
        if (css || inJsx([left.object as Node], true)) say(`sets style. ${fix}`);
      }
      const owner = left.object as Node | undefined;
      if (owner?.type === "MemberExpression" && keyName(owner.property, owner.computed) === "style") say(`sets style. ${fix}`);
    }
    if (node.type === "MemberExpression") {
      const name = String(keyName(node.property, node.computed));
      const owner = node.object as Node;
      if (domLooks.test(name)) say(`uses .${name}. ${fix}`);
      if (name === "setProperty" && owner.type === "MemberExpression" && keyName(owner.property, owner.computed) === "style") say(`sets style. ${fix}`);
    }
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      const name = callee.name ?? (callee.property as Node | undefined)?.name;
      const first = (node.arguments as Node[])[0];
      const element = makesElement.test(String(name)) && first ? (stringOf(first) ?? (first.type === "Literal" ? first.value : undefined)) : undefined;
      if (element !== undefined) say(`makes a plain <${element}>. ${fix}`);
    }
    const written =
      node.type === "Literal" && typeof node.value === "string" ? node.value
      : node.type === "TemplateLiteral" ? (node.quasis as { value: { raw: string } }[]).map((quasi) => quasi.value.raw).join("\0")
      : undefined;
    // href="#add" is a link to a part of the page.
    if (written !== undefined && !linked.has(node) && isColor(written)) {
      say("has a color code. Colors live in packages/platform-kit/src/styles/tokens.css");
    }
  });
}

export function kitProblems(file: string, source: string): string[] {
  if (/\.(css|pcss)$/i.test(file)) {
    const rules = source.replace(/\/\*[\s\S]*?\*\//g, "");
    if (/(?<![\w-])(font(-size)?|--text-[\w-]+):[^;}]*\dpx/.test(rules)) return [`${file} ${textInPixels}`];
    // A size is one of the six of --text-*, not a number or a name of its own.
    if (/(?<![\w-])font(-size)?\s*:[^;{}]*?(?<![\w.-])[\d.]+(r?em|%)/.test(rules) || [...rules.matchAll(/(?<![\w-])--text-([a-z0-9]+(?:-[a-z0-9]+)*)(?=--|\s*:)/g)].some(([, name]) => !textSizes.includes(name!))) {
      return [`${file} ${otherTextSize}`];
    }
    if (/(^|\/)styles\/tokens\.css$/.test(file) || !rules.includes("prefers-color-scheme")) return [];
    return [`${file} asks for prefers-color-scheme. Light and dark are set in tokens.css. Use a color from there`];
  }
  if (!/\.[cm]?[jt]sx?$/.test(file) || /\.test\.[jt]sx?$/.test(file)) return [];
  return walkFile(file, source, (node, say, { keyName }) => {
    if (/^(Import|ExportNamed|ExportAll)/.test(node.type) && node.source) {
      const path = text(node.source);
      if (/^@patria\/(?!platform-kit)|(^|\/)web\//.test(path)) say(`uses ${path}. The kit never depends on the site`);
      else if (/^next(\/|$)/.test(path) && path !== "next/link") say(`uses ${path}. The kit takes only next/link from Next`);
      else if (/^(node:|(fs|pg|axios|swr)(\/|$)|drizzle-orm|aws4fetch|better-auth)/.test(path)) say(`uses ${path}. The kit never loads data. Pass the data in as a prop`);
    }
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      const global = /^(globalThis|window|self)$/.test(String((callee.object as Node | undefined)?.name));
      if ((callee.type === "Identifier" && callee.name === "fetch") || (global && keyName(callee.property, callee.computed) === "fetch")) {
        say("calls fetch. The kit never loads data. Pass the data in as a prop");
      }
    }
    if (node.type === "NewExpression" && /^(XMLHttpRequest|WebSocket|EventSource)$/.test(String((node.callee as Node).name))) {
      say("opens a connection. The kit never loads data. Pass the data in as a prop");
    }
    if (node.type === "ExpressionStatement" && node.directive === "use server") say("runs on the server. The kit never loads data. Move it to the site");
    const written = node.type === "Literal" && typeof node.value === "string" ? node.value : node.type === "TemplateElement" ? (node.value as { raw: string }).raw : "";
    if (/(?<![\w-])not-dark:|@media[^\]{]*prefers-color-scheme/.test(written)) {
      say("styles light or dark by hand. Use a color from tokens.css, which changes with the mode by itself");
    }
    // The picture for link previews has a fixed size, and nobody reads it in a browser.
    if (/(?<![\w-])(text-\[(length:)?[^\]]*\dpx|\[font-size:[^\]]*\dpx)/.test(written) && !file.endsWith("share-picture.tsx")) say(textInPixels);
    else if (otherSize.test(written) && !file.endsWith("share-picture.tsx")) say(otherTextSize);
    if (namedInBrackets.test(written)) say("names a color in brackets. Use a color from tokens.css");
  });
}

const textInPixels = "sets the size of text in pixels. Use rem, so it grows with the text size that a reader set in the browser: 16px is 1rem";

const textSizes = ["meta", "ui", "read", "card-title", "h2", "title"];
const otherTextSize = `has a text size outside the six. Use ${textSizes.map((name) => `text-${name}`).join(", ")}`;
/** text-sm, text-[0.9rem], text-[length:var(--x)], [font-size:1.2em] */
const otherSize = /(?<![\w-])(text-(xs|sm|base|lg|[2-9]?xl)(?![\w-])|text-\[(length:|-?\.?\d|clamp\(|calc\(|min\(|max\()|\[font-size:(?!inherit\]))/;

/** bg-[red], text-[white]/50, [color:red] */
const namedInBrackets = new RegExp(
  String.raw`(?<![\w-])(?:(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|fill|stroke|outline|shadow|from|via|to|decoration|accent|caret|divide|placeholder)-\[(?:color:)?|\[(?:color|background(?:-color)?|border-color|fill|stroke):)(?:${namedColors})\]`,
  "i",
);

const text = (node: unknown) => String((node as Node | undefined)?.value ?? "");
const patterns = new WeakSet<object>();
/** `const { className } = props` reads a value. It doesn't set one. */
const insidePattern = (node: Node) => patterns.has(node);

function everyNode(value: unknown, visit: (node: Node) => void, parents: Node[] = []) {
  if (Array.isArray(value)) return value.forEach((item) => everyNode(item, visit, parents));
  if (!value || typeof value !== "object") return;
  const node = value as Node;
  const inner = typeof node.type === "string" ? [node, ...parents] : parents;
  if (typeof node.type === "string") visit(node);
  for (const [key, child] of Object.entries(node)) if (key !== "parent") everyNode(child, visit, inner);
}

interface Context {
  /** Where each imported name comes from. */
  from: Map<string, string>;
  /** The nodes around this one, nearest first. */
  parents: Node[];
  /** The text of an expression, when it can be read without running the code. */
  stringOf: (node: Node) => string | undefined;
  keyName: (key: unknown, computed: unknown) => string | undefined;
  /** Whether an object inside `parents` ends up on an element. */
  inJsx: (parents: Node[], byName?: boolean) => boolean;
}

/** The variables that are put on an element: {...props} or prop={props}. */
function namesOnElements(program: unknown) {
  const names = new Set<string>();
  const add = (node: Node | undefined) => {
    if (!node) return;
    if (node.type === "Identifier") names.add(String(node.name));
    if (node.type === "LogicalExpression") add(node.right as Node);
    if (node.type === "ConditionalExpression") [node.consequent, node.alternate].forEach((side) => add(side as Node));
  };
  everyNode(program, (node) => {
    if (node.type === "JSXSpreadAttribute" || node.type === "SpreadElement") add(node.argument as Node);
    if (node.type === "JSXExpressionContainer") add(node.expression as Node);
  });
  return names;
}

function walkFile(file: string, source: string, visit: (node: Node, say: (problem: string) => void, context: Context) => void) {
  const { program, errors } = parseSync(file, source);
  if (errors.length) return [`${file} can't be read: ${errors[0]!.message}`];
  const problems: string[] = [];
  const from = new Map<string, string>();
  for (const node of program.body as unknown as Node[]) {
    if (node.type !== "ImportDeclaration") continue;
    for (const item of node.specifiers as Node[]) from.set(String((item.local as Node).name), text(node.source));
  }

  const values = new Map<string, Node>();
  everyNode(program, (node) => {
    const [id, value] = node.type === "VariableDeclarator" ? [node.id, node.init] : node.type === "AssignmentPattern" ? [node.left, node.right] : [];
    if ((id as Node | undefined)?.type === "Identifier" && value) values.set(String((id as Node).name), value as Node);
  });
  const stringOf = (node: Node, seen = new Set<string>()): string | undefined => {
    const read = (inner: unknown) => stringOf(inner as Node, new Set(seen));
    const join = (parts: (string | undefined)[]) => (parts.includes(undefined) ? undefined : parts.join(""));
    switch (node.type) {
      case "Literal":
        return typeof node.value === "string" ? node.value : undefined;
      case "Identifier":
      case "JSXIdentifier": {
        const name = String(node.name);
        const value = values.get(name);
        if (!value || seen.has(name)) return undefined;
        return stringOf(value, seen.add(name));
      }
      case "TemplateLiteral":
        return join(
          (node.quasis as { value: { cooked: string } }[]).flatMap((quasi, i) => {
            const expression = (node.expressions as Node[])[i];
            return expression ? [quasi.value.cooked, read(expression)] : [quasi.value.cooked];
          }),
        );
      case "BinaryExpression":
        return node.operator === "+" ? join([read(node.left), read(node.right)]) : undefined;
      case "ConditionalExpression":
        return read(node.consequent) ?? read(node.alternate);
      case "LogicalExpression":
        return read(node.left) ?? read(node.right);
      case "ParenthesizedExpression":
      case "TSAsExpression":
      case "TSSatisfiesExpression":
      case "TSNonNullExpression":
        return read(node.expression);
    }
    return undefined;
  };
  const keyName = (key: unknown, computed: unknown) => {
    const node = key as Node | undefined;
    if (!node) return undefined;
    if (computed) return stringOf(node);
    return String(node.name ?? node.value);
  };

  const onElements = namesOnElements(program);
  const inJsx = (parents: Node[], byName = false) => {
    // `byName`: the first parent is the variable itself, as in `props.style = look`.
    if (byName) return parents[0]?.type === "Identifier" && onElements.has(String(parents[0].name));
    for (const node of parents) {
      if (/^(JSXSpreadAttribute|JSXExpressionContainer|SpreadElement)$/.test(node.type)) return true;
      if (node.type === "VariableDeclarator") return onElements.has(String((node.id as Node).name));
      if (node.type === "CallExpression") {
        const callee = node.callee as Node;
        return makesElement.test(String(callee.name ?? (callee.property as Node | undefined)?.name));
      }
      if (/Statement$|Function|^NewExpression$/.test(node.type)) return false;
    }
    return false;
  };

  const walk = (value: unknown, parents: Node[]) => {
    if (Array.isArray(value)) return value.forEach((item) => walk(item, parents));
    if (!value || typeof value !== "object") return;
    const node = value as Node;
    let inner = parents;
    if (typeof node.type === "string") {
      if (node.type === "ObjectPattern") (node.properties as object[]).forEach((item) => patterns.add(item));
      const say = (problem: string) => problems.push(`${file}:${source.slice(0, node.start).split("\n").length} ${problem}`);
      visit(node, say, { from, parents, stringOf, keyName, inJsx });
      inner = [node, ...parents];
    }
    for (const [key, child] of Object.entries(node)) if (key !== "parent") walk(child, inner);
  };
  walk(program, []);
  return [...new Set(problems)];
}
