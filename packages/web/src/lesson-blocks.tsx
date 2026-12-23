/**
 * A lesson's stored JSON as kit parts. The one place that shows lessons.
 * The JSON is trusted for nothing: anything in it may be missing or of the wrong type.
 */
import { Callout } from "@patria/platform-kit/parts/callout";
import { CodeBlock, InlineCode } from "@patria/platform-kit/parts/code-block";
import { Heading } from "@patria/platform-kit/parts/heading";
import { Emphasis, LineBreak, Strong } from "@patria/platform-kit/parts/inline-text";
import { BulletList, LessonBody } from "@patria/platform-kit/parts/lesson-body";
import { Text } from "@patria/platform-kit/parts/text";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { Fragment, type ReactNode } from "react";

type Node = { type?: unknown; text?: unknown; attrs?: Record<string, unknown> | null; marks?: unknown; content?: unknown };

const known = new Set<unknown>(["doc", "paragraph", "heading", "bulletList", "orderedList", "listItem", "codeBlock", "callout", "text", "hardBreak"]);
/** No real lesson nests this far. Deeper down only the text is shown, so rendering never runs out of stack. */
const deepest = 100;
const cantShow = "This part can't be shown yet.";

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && !Array.isArray(value);
const inside = (node: Node) => (Array.isArray(node.content) ? node.content.filter(isNode) : []);
const isInline = (node: Node) => node.type === "text" || node.type === "hardBreak";

/** The node and everything in it, in reading order. A loop, so no depth is too much. */
function* everything(node: Node) {
  const left = [node];
  for (let next = left.pop(); next; next = left.pop()) {
    yield next;
    const children = inside(next);
    for (let i = children.length - 1; i >= 0; i--) left.push(children[i]!);
  }
}

function textOf(node: Node) {
  let out = "";
  for (const { type, text } of everything(node)) out += type === "hardBreak" ? "\n" : typeof text === "string" ? text : "";
  return out;
}

function isVisible(body: Node) {
  for (const { type, text } of everything(body)) if (!known.has(type) || (typeof text === "string" && text.trim())) return true;
  return false;
}

function safeLink(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function marked(node: Node): ReactNode {
  if (typeof node.text !== "string") return null;
  const marks = Array.isArray(node.marks) ? node.marks.filter(isNode) : [];
  // Code goes innermost, because it takes only text.
  let out: ReactNode = marks.some((mark) => mark.type === "code") ? <InlineCode>{node.text}</InlineCode> : node.text;
  for (const { type, attrs } of marks) {
    if (type === "bold") out = <Strong>{out}</Strong>;
    else if (type === "italic") out = <Emphasis>{out}</Emphasis>;
  }
  // One link at most: a link inside a link isn't valid, and the browser would draw the page again.
  const href = marks.filter((mark) => mark.type === "link").map((mark) => safeLink(mark.attrs?.href)).find(Boolean);
  return href ? <TextLink href={href} rel="nofollow noopener noreferrer">{out}</TextLink> : out;
}

/** What stands inside a line of text. */
function inline(nodes: Node[], depth: number): ReactNode[] {
  return nodes.map((node, i) => {
    if (node.type === "hardBreak") return <LineBreak key={i} />;
    if (node.type === "text") return <Fragment key={i}>{marked(node)}</Fragment>;
    return (
      <Fragment key={i}>
        <Text as="span" tone="muted">{cantShow}</Text> {depth < deepest ? <>{marked(node)}{inline(inside(node), depth + 1)}</> : textOf(node)}
      </Fragment>
    );
  });
}

/** Blocks below each other. Text that stands between them gets a paragraph of its own. */
function blocks(nodes: Node[], depth: number): ReactNode[] {
  const out: ReactNode[] = [];
  let line: Node[] = [];
  const endLine = () => {
    if (line.length) out.push(<Text key={out.length}>{inline(line, depth)}</Text>);
    line = [];
  };
  for (const node of nodes) {
    if (isInline(node)) line.push(node);
    else {
      endLine();
      out.push(<Block key={out.length} node={node} depth={depth + 1} />);
    }
  }
  endLine();
  return out;
}

function Block({ node, depth }: { node: Node; depth: number }): ReactNode {
  const unknown = <Text tone="muted">{cantShow}</Text>;
  if (depth > deepest) {
    return (
      <>
        {unknown}
        <Text>{textOf(node)}</Text>
      </>
    );
  }
  const children = inside(node);
  switch (node.type) {
    case "paragraph":
      return <Text>{inline(children, depth)}</Text>;
    case "heading":
      // The page's h1 is the lesson's title.
      return <Heading level={typeof node.attrs?.level === "number" && node.attrs.level >= 3 ? 3 : 2}>{inline(children, depth)}</Heading>;
    case "bulletList":
    case "orderedList": {
      const start = node.attrs?.start;
      const items = children.map((child) => blocks(child.type === "listItem" ? inside(child) : [child], depth));
      return <BulletList items={items} numbered={node.type === "orderedList"} start={Number.isInteger(start) ? (start as number) : undefined} />;
    }
    case "listItem":
      return <>{blocks(children, depth)}</>;
    case "codeBlock":
      return (
        <>
          <CodeBlock code={textOf(node)} />
          {children.some((child) => !isInline(child)) && unknown}
        </>
      );
    case "callout":
      return <Callout>{inline(children, depth)}</Callout>;
    default:
      return (
        <>
          {unknown}
          {typeof node.text === "string" && <Text>{node.text}</Text>}
          {blocks(children, depth)}
        </>
      );
  }
}

export function LessonBlocks({ body }: { body: unknown }) {
  const shown = isNode(body) && body.type === "doc" && isVisible(body);
  return <LessonBody>{shown ? blocks(inside(body), 0) : <Text tone="muted">This lesson is empty.</Text>}</LessonBody>;
}
