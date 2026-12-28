/**
 * A lesson's stored JSON as kit parts. The one place that shows lessons.
 * The JSON is trusted for nothing: anything in it may be missing or of the wrong type.
 */
import { Callout } from "@patria/platform-kit/parts/callout";
import { CodeBlock, InlineCode } from "@patria/platform-kit/parts/code-block";
import { Heading } from "@patria/platform-kit/parts/heading";
import { Emphasis, LineBreak, Strong } from "@patria/platform-kit/parts/inline-text";
import { BulletList, LessonBody } from "@patria/platform-kit/parts/lesson-body";
import { LessonFile } from "@patria/platform-kit/parts/lesson-file";
import { LessonImage } from "@patria/platform-kit/parts/lesson-image";
import { LessonReference } from "@patria/platform-kit/parts/lesson-reference";
import { Text } from "@patria/platform-kit/parts/text";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { Video } from "@patria/platform-kit/parts/video";
import { Fragment, type ReactNode } from "react";
import { filePath, imagePath } from "./address";
import { isFileKind } from "./file-kinds";
import { misleads } from "./link-words";
import { captionOf, everything, fileNameOf, inside, isFileSize, isImageId, isNode, isVideoId, isVisible, referenceOf, safeLink, type LessonNode as Node } from "./lesson-json";

/** No real lesson nests this far. Deeper down only the text is shown, so rendering never runs out of stack. */
const deepest = 100;
const cantShow = "This part can't be shown yet.";

const isInline = (node: Node) => node.type === "text" || node.type === "hardBreak";

function textOf(node: Node) {
  let out = "";
  for (const { type, text } of everything(node)) out += type === "hardBreak" ? "\n" : typeof text === "string" ? text : "";
  return out;
}

const marksOf = (node: Node) => (Array.isArray(node.marks) ? node.marks.filter(isNode) : []);
/** Where the text leads: the first link of its that is safe. */
const hrefOf = (node: Node) =>
  node.type === "text" && typeof node.text === "string" ? marksOf(node).filter((mark) => mark.type === "link").map((mark) => safeLink(mark.attrs?.href)).find(Boolean) : undefined;

function marked(node: Node, linked = true): ReactNode {
  if (typeof node.text !== "string") return null;
  const marks = marksOf(node);
  // Code goes innermost, because it takes only text.
  let out: ReactNode = marks.some((mark) => mark.type === "code") ? <InlineCode>{node.text}</InlineCode> : node.text;
  for (const { type, attrs } of marks) {
    if (type === "bold") out = <Strong>{out}</Strong>;
    else if (type === "italic") out = <Emphasis>{out}</Emphasis>;
  }
  // One link at most: a link inside a link isn't valid, and the browser would draw the page again.
  const href = linked ? hrefOf(node) : undefined;
  return href ? <TextLink href={href} rel="nofollow noopener noreferrer">{out}</TextLink> : out;
}

/** What stands inside a line of text. */
function inline(nodes: Node[], depth: number): ReactNode[] {
  // One link can be cut into several texts, by a bold letter in it, so their words are judged together.
  const misleading = new Set<Node>();
  for (let start = 0, end = 0; start < nodes.length; start = end) {
    const href = hrefOf(nodes[start]!);
    for (end = start + 1; href && end < nodes.length && hrefOf(nodes[end]!) === href; end++);
    const run = nodes.slice(start, end);
    if (href && misleads(run.map((node) => node.text as string).join(""), href)) for (const node of run) misleading.add(node);
  }
  const shown = nodes.map((node, i) => {
    if (node.type === "hardBreak") return <LineBreak key={i} />;
    if (node.type === "text") return <Fragment key={i}>{marked(node, !misleading.has(node))}</Fragment>;
    return (
      <Fragment key={i}>
        <Text as="span" tone="muted">{cantShow}</Text> {depth < deepest ? <>{marked(node)}{inline(inside(node), depth + 1)}</> : textOf(node)}
      </Fragment>
    );
  });
  // A break at the very end has no height in a browser, and in the editor it is an empty line.
  if (nodes.at(-1)?.type === "hardBreak") shown.push(<LineBreak key={nodes.length} />);
  return shown;
}

/** Blocks below each other. Text that stands between them gets a paragraph of its own. `ids` names some of them. */
function blocks(nodes: Node[], depth: number, ids?: Map<Node, string>): ReactNode[] {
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
      out.push(<Block key={out.length} node={node} depth={depth + 1} id={ids?.get(node)} />);
    }
  }
  endLine();
  return out;
}

function Block({ node, depth, id }: { node: Node; depth: number; id?: string }): ReactNode {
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
      return <Heading level={levelOf(node)} id={id}>{inline(children, depth)}</Heading>;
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
    case "image": {
      const { id, alt, caption, width, height } = node.attrs ?? {};
      if (!isImageId(id)) break;
      const size = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : undefined);
      return <LessonImage src={imagePath(id)} alt={typeof alt === "string" ? alt : ""} caption={captionOf(caption)} width={size(width)} height={size(height)} />;
    }
    case "youtube": {
      const videoId = node.attrs?.videoId;
      if (!isVideoId(videoId)) break;
      return <Video videoId={videoId} />;
    }
    case "file": {
      const { id, name, kind, bytes } = node.attrs ?? {};
      if (!isImageId(id) || !isFileKind(kind) || !isFileSize(bytes)) break;
      const shown = fileNameOf(name) ?? "";
      // The download is called what its card says.
      return <LessonFile href={filePath(id, shown)} name={shown} kind={kind} bytes={bytes} />;
    }
    case "reference": {
      const card = referenceOf(node.attrs);
      if (!card) break;
      return <LessonReference {...card} />;
    }
  }
  // A block we don't know, a picture, video or file without a good id, or a card that leads nowhere good.
  return (
    <>
      {unknown}
      {typeof node.text === "string" && <Text>{node.text}</Text>}
      {blocks(children, depth)}
    </>
  );
}

const levelOf = (node: Node) => (typeof node.attrs?.level === "number" && node.attrs.level >= 3 ? 3 : 2);

/** The lines of a lesson, without the empty ones at the end: those are nothing to read, the editor keeps one to write in. */
function linesOf(body: unknown) {
  if (!isNode(body) || !isVisible(body)) return undefined;
  const lines = inside(body);
  while (lines.at(-1)?.type === "paragraph" && !inside(lines.at(-1)!).length) lines.pop();
  return lines;
}

/** The headings a reader can jump to, in order. */
const headings = (lines: Node[]) =>
  lines
    .filter((node) => node.type === "heading" && levelOf(node) === 2)
    .map((node) => ({ node, title: textOf(node).trim() }))
    .filter(({ title }) => title)
    .map((each, index) => ({ ...each, id: `part-${index + 1}` }));

/** The parts of a lesson, for the list beside it: their words, and the ids that LessonBlocks gives their headings. */
export const lessonParts = (body: unknown) => headings(linesOf(body) ?? []).map(({ id, title }) => ({ id, title }));

/**
 * Whether the lesson is written right to left: then it runs that way as a whole, and a paragraph that starts with "Git"
 * doesn't turn round. Code doesn't count, because it is always Latin.
 */
function rightToLeft(lines: Node[]) {
  const read = (nodes: Node[], depth: number): string =>
    nodes
      .map((node) =>
        node.type === "codeBlock" || marksOf(node).some((mark) => mark.type === "code") ? ""
        : typeof node.text === "string" ? node.text
        : depth < deepest ? read(inside(node), depth + 1)
        : "",
      )
      .join(" ");
  const words = read(lines, 0);
  const letters = (range: RegExp) => words.match(range)?.length ?? 0;
  return letters(/[\u0590-\u08FF\uFB1D-\uFEFC]/g) > letters(/[A-Za-z\u00C0-\u024F\u3040-\u30FF\u4E00-\u9FFF]/g) * 0.5;
}

export function LessonBlocks({ body }: { body: unknown }) {
  const lines = linesOf(body);
  if (!lines) {
    return (
      <LessonBody>
        <Text tone="muted">This lesson is empty.</Text>
      </LessonBody>
    );
  }
  const ids = new Map(headings(lines).map(({ node, id }) => [node, id]));
  return <LessonBody rtl={rightToLeft(lines)}>{blocks(lines, 0, ids)}</LessonBody>;
}
