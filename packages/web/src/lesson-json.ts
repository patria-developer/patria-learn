/**
 * What a stored lesson is made of. The page that shows lessons and the server that saves them both read this list.
 * The JSON comes from outside, so anything in it may be missing or of the wrong type.
 */
import { isFileKind } from "./file-kinds";
import { limits } from "./limits";
import { misleads } from "./link-words";
import { isReferenceKind, type ReferenceKind } from "./reference-kinds";
import { canBeSeen, clean, cleanLine } from "./text";

export type LessonNode = { type?: unknown; text?: unknown; attrs?: Record<string, unknown> | null; marks?: unknown; content?: unknown };

/** Every block a lesson can hold, with what is stored about it. A new block starts here. */
const blocks: Record<string, readonly string[]> = {
  doc: [],
  paragraph: [],
  heading: ["level"],
  bulletList: [],
  orderedList: ["start"],
  listItem: [],
  codeBlock: [],
  callout: [],
  image: ["id", "alt", "caption", "width", "height"],
  youtube: ["videoId"],
  file: ["id", "name", "kind", "bytes"],
  reference: ["url", "title", "description", "kind"],
  text: [],
  hardBreak: [],
};
const marks: Record<string, readonly string[]> = { bold: [], italic: [], code: [], link: ["href"] };

export const isKnownBlock = (type: unknown) => typeof type === "string" && Object.hasOwn(blocks, type);
export const isNode = (value: unknown): value is LessonNode => typeof value === "object" && value !== null && !Array.isArray(value);
export const inside = (node: LessonNode) => (Array.isArray(node.content) ? node.content.filter(isNode) : []);

/** The node and everything in it, in reading order. A loop, so no depth is too much. */
export function* everything(node: LessonNode) {
  const left = [node];
  for (let next = left.pop(); next; next = left.pop()) {
    yield next;
    const children = inside(next);
    for (let i = children.length - 1; i >= 0; i--) left.push(children[i]!);
  }
}

/** What a reader sees although it has no words of its own. */
const seen = new Set<unknown>(["image", "youtube", "file", "reference"]);

/** Whether a reader would see anything: words, a picture, a video, a file, a reference, or a block this version doesn't know. */
export function isVisible(body: unknown) {
  if (!isNode(body) || body.type !== "doc") return false;
  for (const { type, text } of everything(body)) {
    if (!isKnownBlock(type) || seen.has(type) || (typeof text === "string" && canBeSeen(text))) return true;
  }
  return false;
}

/** The id of a YouTube video. Only this is stored, never an address. */
export const isVideoId = (value: unknown): value is string => typeof value === "string" && /^[\w-]{11}$/.test(value);
/** The id of an uploaded picture or file: 32 letters and numbers nobody can guess. */
export const isImageId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);

/** An address a link may lead to, or undefined. A name in front of an @ makes `https://bank.com@evil.example` look like a bank. */
export function safeLink(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.username || url.password) return undefined;
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** A picture's caption as it is stored and shown: one line that is never over the limit. Undefined when it isn't text. */
export const captionOf = (value: unknown) => (typeof value === "string" ? cleanLine(cleanLine(value).slice(0, limits.caption)) : undefined);

/** The name readers see on a file's card, as it is stored and shown: one line, never over the limit. Undefined when it isn't text. */
export const fileNameOf = (value: unknown) => (typeof value === "string" ? cleanLine(cleanLine(value).slice(0, limits.title)) : undefined);
/** How large a file's card may say the file is. */
export const isFileSize = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0 && (value as number) <= limits.fileBytes;

export type Reference = { url: string; title: string; description: string; kind: ReferenceKind };

/**
 * A card that leads to another site, as it is stored and shown, or undefined when it can't be one: its address isn't a
 * safe web address, it is of a kind we don't know, or its words hold the written-out address of another site.
 * Words can still name one, as "Sign in at github.com" does. What a reader can trust is the site, which the card always
 * takes from the address. The editor, the server and the lesson page all ask this.
 */
export function referenceOf(card: unknown): Reference | undefined {
  if (typeof card !== "object" || card === null) return undefined;
  const { url, title, description, kind } = card as Record<string, unknown>;
  const address = safeLink(url);
  if (!address || !/^https?:/.test(address) || address.length > limits.address || !isReferenceKind(kind)) return undefined;
  const line = (value: unknown, most: number) => (typeof value === "string" ? cleanLine(cleanLine(value).slice(0, most)) : "");
  const words = { title: line(title, limits.title), description: line(description, limits.description) };
  if ([words.title, words.description].some((said) => misleads(said, address, { bareNames: false }))) return undefined;
  return { url: address, ...words, kind };
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
class NotALesson extends Error {}
const mustHold = new Set(["doc", "bulletList", "orderedList", "listItem"]);

function keep(from: unknown, names: readonly string[]): { [key: string]: Json } {
  const all = isNode(from) ? (from as Record<string, unknown>) : {};
  const out: { [key: string]: Json } = {};
  for (const name of names) {
    const value = Object.hasOwn(all, name) ? all[name] : undefined;
    if (typeof value === "string") out[name] = clean(value);
    else if (typeof value === "number" || typeof value === "boolean" || value === null) out[name] = value;
  }
  return out;
}

function copy(node: unknown, depth: number): Json {
  if (!isNode(node) || typeof node.type !== "string" || !Object.hasOwn(blocks, node.type) || depth > limits.lessonDepth) throw new NotALesson();
  const out: { [key: string]: Json } = { type: node.type };
  const attrs = keep(node.attrs, blocks[node.type]!);
  if ((node.type === "image" && !isImageId(attrs.id)) || (node.type === "youtube" && !isVideoId(attrs.videoId))) throw new NotALesson();
  if (node.type === "file") {
    if (!isImageId(attrs.id) || !isFileKind(attrs.kind) || !isFileSize(attrs.bytes)) throw new NotALesson();
    // Without a name the card still shows, and the editor asks for one.
    attrs.name = fileNameOf(attrs.name) ?? "";
  }
  if (node.type === "image" && Object.hasOwn(attrs, "caption")) {
    const caption = captionOf(attrs.caption);
    if (caption === undefined) delete attrs.caption;
    else attrs.caption = caption;
  }
  if (node.type === "reference") {
    const card = referenceOf(attrs);
    if (!card) throw new NotALesson();
    Object.assign(attrs, card);
  }
  if (Object.keys(attrs).length) out.attrs = attrs;
  if (node.type === "text") {
    const text = typeof node.text === "string" ? clean(node.text) : "";
    // The editor refuses a text without letters, so a lesson with one couldn't be opened again.
    if (!text) return null;
    out.text = text;
  }
  if (Array.isArray(node.marks)) {
    const kept = node.marks.filter(isNode).filter(({ type }) => typeof type === "string" && Object.hasOwn(marks, type));
    if (kept.length !== node.marks.length) throw new NotALesson();
    out.marks = kept.map((mark): Json => {
      const about = keep(mark.attrs, marks[mark.type as string]!);
      return { type: mark.type as string, ...(Object.keys(about).length ? { attrs: about } : {}) };
    });
  }
  if (Array.isArray(node.content)) out.content = node.content.map((child) => copy(child, depth + 1)).filter((child) => child !== null);
  // The editor doesn't open a lesson with one of these empty, so they never get stored that way.
  if (mustHold.has(node.type) && !(out.content as Json[] | undefined)?.length) {
    if (node.type !== "doc") return null;
    out.content = [{ type: "paragraph" }];
  }
  return out;
}

/** A new lesson. An editor needs a paragraph to write in. */
export const emptyLesson = { type: "doc", content: [{ type: "paragraph" }] };

/**
 * A lesson as it may be stored: only blocks we know, only what they need. Otherwise, why it can't be.
 * `images` are the uploads it shows: its pictures and its files.
 */
export function storable(body: unknown): { body: Json; empty: boolean; images: string[] } | "not-a-lesson" | "too-long" {
  try {
    if (!isNode(body) || body.type !== "doc") return "not-a-lesson";
    const kept = copy(body, 0);
    if (Buffer.byteLength(JSON.stringify(kept)) > limits.lessonBytes) return "too-long";
    const images = [...everything(kept as LessonNode)].flatMap(({ type, attrs }) => ((type === "image" || type === "file") && isImageId(attrs?.id) ? [attrs.id] : []));
    return { body: kept, empty: !isVisible(kept), images: [...new Set(images)] };
  } catch (error) {
    if (error instanceof NotALesson) return "not-a-lesson";
    throw error;
  }
}

/** The id in any address YouTube gives for one video, or undefined. */
export function videoIdFrom(address: string): string | undefined {
  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  const [first, second] = url.pathname.slice(1).split("/");
  const id =
    host === "youtu.be" ? first
    : host !== "youtube.com" && host !== "youtube-nocookie.com" ? undefined
    : first === "watch" ? url.searchParams.get("v")
    : ["embed", "shorts", "live"].includes(first ?? "") ? second
    : undefined;
  return isVideoId(id) ? id : undefined;
}
