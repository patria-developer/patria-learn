/**
 * What the lesson editor can hold: exactly the blocks and marks a lesson is stored with
 * (packages/web/src/lesson-json.ts). A test there makes one of each and saves it.
 */
import { mergeAttributes, Node, type AnyExtension, type Attributes, type Extensions, type Mark, type NodeViewRenderer } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import type { Reference } from "#parts/lesson-reference";
import { bulletListClasses, calloutClasses, codeBlockClasses, emphasisClasses, headingSizes, inlineCodeClasses, linkClasses, listClasses, numberedListClasses, paragraphClasses } from "#lib/lesson-classes";

export type SchemaOptions = {
  imageSrc: (id: string) => string;
  safeLink: (address: string) => string | undefined;
  videoIdFrom: (address: string) => string | undefined;
  /** A card that leads to another site as it may be saved, or undefined. */
  referenceOf: (card: unknown) => Reference | undefined;
  /** How a picture, a video, a file and a card are drawn while writing. Without them they are drawn as copied HTML is. */
  imageView?: NodeViewRenderer;
  youtubeView?: NodeViewRenderer;
  fileView?: NodeViewRenderer;
  referenceView?: NodeViewRenderer;
  /** The largest file a lesson takes, in bytes. A pasted card that says more could never be saved. */
  maxFileBytes?: number;
};

/** The server saves no other shape of id, for a picture or a file. */
const imageId = /^[0-9a-f]{32}$/;

const number = (value: string | null) => (value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : null);

function image({ imageSrc, imageView }: SchemaOptions) {
  return Node.create({
    name: "image",
    group: "block",
    atom: true,
    draggable: true,
    addAttributes: () => ({
      id: { default: null, parseHTML: (element) => element.getAttribute("data-lesson-image"), renderHTML: () => ({}) },
      alt: { default: "", parseHTML: (element) => element.getAttribute("alt") ?? "" },
      // Under the picture, for every reader. Copied along with the picture.
      caption: { default: "", parseHTML: (element) => element.getAttribute("data-caption") ?? "", renderHTML: (attributes) => (attributes.caption ? { "data-caption": attributes.caption } : {}) },
      width: { default: null, parseHTML: (element) => number(element.getAttribute("width")) },
      height: { default: null, parseHTML: (element) => number(element.getAttribute("height")) },
    }),
    // Only our own pictures, copied from a lesson. A picture from another address is left out.
    parseHTML: () => [{ tag: "img[data-lesson-image]", getAttrs: (element) => (imageId.test(element.getAttribute("data-lesson-image") ?? "") ? null : false) }],
    renderHTML: ({ node, HTMLAttributes }) => ["img", mergeAttributes(HTMLAttributes, { "data-lesson-image": node.attrs.id, src: imageSrc(String(node.attrs.id)) })],
    ...(imageView && { addNodeView: () => imageView }),
  });
}

function youtube({ videoIdFrom, youtubeView }: SchemaOptions) {
  const isId = (value: string | null) => value !== null && videoIdFrom(`https://youtu.be/${value}`) === value;
  return Node.create({
    name: "youtube",
    group: "block",
    atom: true,
    draggable: true,
    addAttributes: () => ({
      videoId: { default: null, parseHTML: (element) => element.getAttribute("data-youtube"), renderHTML: (attributes) => ({ "data-youtube": attributes.videoId }) },
    }),
    parseHTML: () => [{ tag: "div[data-youtube]", getAttrs: (element) => (isId(element.getAttribute("data-youtube")) ? null : false) }],
    renderHTML: ({ HTMLAttributes }) => ["div", HTMLAttributes],
    ...(youtubeView && { addNodeView: () => youtubeView }),
  });
}

/** A file readers download. The server saves no other kinds, and no size that isn't a whole number above 0. */
const fileKinds = ["pdf", "docx", "txt", "md", "csv"];
const wholeNumber = (value: string | null) => (value && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null);

function file({ fileView, maxFileBytes = Infinity }: SchemaOptions) {
  const fileBytes = (value: string | null) => {
    const bytes = wholeNumber(value);
    return bytes && bytes <= maxFileBytes ? bytes : null;
  };
  const data = (name: string) => ({ parseHTML: (element: HTMLElement) => element.getAttribute(`data-${name}`), renderHTML: (attributes: Record<string, unknown>) => ({ [`data-${name}`]: attributes[name] }) });
  return Node.create({
    name: "file",
    group: "block",
    atom: true,
    draggable: true,
    addAttributes: () => ({
      id: { default: null, parseHTML: (element) => element.getAttribute("data-lesson-file"), renderHTML: (attributes) => ({ "data-lesson-file": attributes.id }) },
      // The name readers see.
      name: { default: "", parseHTML: (element) => element.getAttribute("data-name") ?? "", renderHTML: (attributes) => ({ "data-name": attributes.name }) },
      kind: { default: null, ...data("kind") },
      bytes: { default: null, parseHTML: (element) => fileBytes(element.getAttribute("data-bytes")), renderHTML: (attributes) => ({ "data-bytes": attributes.bytes }) },
    }),
    // Only our own files, copied from a lesson.
    parseHTML: () => [
      {
        tag: "div[data-lesson-file]",
        getAttrs: (element) => (imageId.test(element.getAttribute("data-lesson-file") ?? "") && fileKinds.includes(element.getAttribute("data-kind") ?? "") && fileBytes(element.getAttribute("data-bytes")) ? null : false),
      },
    ],
    renderHTML: ({ HTMLAttributes }) => ["div", HTMLAttributes],
    ...(fileView && { addNodeView: () => fileView }),
  });
}

/** A card that leads to another site. */
function reference({ referenceOf, referenceView }: SchemaOptions) {
  const names = ["url", "title", "description", "kind"] as const;
  const read = (element: HTMLElement) => referenceOf(Object.fromEntries(names.map((name) => [name, element.getAttribute(`data-${name}`) ?? ""])));
  return Node.create({
    name: "reference",
    group: "block",
    atom: true,
    draggable: true,
    // Anyone can put such a card on the clipboard, so it is looked at like one that is typed. Each attribute is read from
    // the card that passed: without that, the editor would take a plain `url` or `title` of the element as it is.
    addAttributes: () =>
      Object.fromEntries(
        names.map((name) => [
          name,
          {
            default: name === "url" || name === "kind" ? null : "",
            parseHTML: (element: HTMLElement) => read(element)?.[name],
            renderHTML: (attributes: Record<string, unknown>) => ({ [`data-${name}`]: attributes[name] }),
          },
        ]),
      ),
    parseHTML: () => [{ tag: "div[data-lesson-reference]", getAttrs: (element) => (read(element) ? null : false) }],
    renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-lesson-reference": "" })],
    ...(referenceView && { addNodeView: () => referenceView }),
  });
}

const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "inline*",
  defining: true,
  parseHTML: () => [{ tag: "div[data-callout]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-callout": "", dir: "auto", class: calloutClasses }), 0],
});

export function lessonExtensions(options: SchemaOptions): Extensions {
  const { safeLink } = options;
  // Pasting and typing see "example.com" before it has its https://.
  const allowed = (address: string) => Boolean(safeLink(address) ?? (/^[^\s/:?#]+\.[a-z]{2,}([/?#]|$)/i.test(address) && safeLink(`https://${address}`)));

  // StarterKit's own list of extensions, so that the ones needing other attributes or rules can be swapped.
  // Its packages aren't dependencies of the kit, so they can't be imported by name.
  const kit = StarterKit.config.addExtensions!.call({
    options: {
      blockquote: false,
      horizontalRule: false,
      strike: false,
      underline: false,
      heading: { levels: [2, 3] },
      paragraph: { HTMLAttributes: { class: paragraphClasses } },
      italic: { HTMLAttributes: { class: emphasisClasses } },
      bulletList: { HTMLAttributes: { class: `${listClasses} ${bulletListClasses}`, dir: "auto" } },
      orderedList: { HTMLAttributes: { class: `${listClasses} ${numberedListClasses}`, dir: "auto" } },
      codeBlock: { HTMLAttributes: { class: codeBlockClasses, dir: "ltr" } },
      code: { HTMLAttributes: { class: inlineCodeClasses, dir: "ltr" } },
      link: { openOnClick: false, defaultProtocol: "https", isAllowedUri: allowed, HTMLAttributes: { class: linkClasses, target: null, rel: null } },
    },
  } as never) as AnyExtension[];

  const changed = kit.map((extension) => {
    switch (extension.name) {
      case "heading":
        return (extension as Node).extend({
          // The stored level decides the size. The page's h1 is the lesson's title.
          renderHTML({ node, HTMLAttributes }) {
            const level = node.attrs.level >= 3 ? 3 : 2;
            return [`h${level}`, mergeAttributes(HTMLAttributes, { class: level === 3 ? headingSizes.md : headingSizes.lg }), 0];
          },
        });
      // Only the attributes that are saved: an extra one would be lost on saving.
      case "orderedList":
        return (extension as Node).extend({
          addAttributes() {
            return { start: (this.parent!() as Attributes).start! };
          },
          // Its only one makes a list of pasted text that starts with "1.". Here that is offered: see paste-offer.ts.
          addProseMirrorPlugins: () => [],
        });
      case "codeBlock":
        return (extension as Node).extend({ addAttributes: () => ({}) });
      // The page shows code together with bold, italic and a link, so the editor takes them together too.
      // Pasted text stays as it is: these would take the signs out of "**/*.ts" and __init__. See paste-offer.ts.
      case "code":
        return (extension as Mark).extend({ excludes: "", addPasteRules: () => [] });
      case "bold":
      case "italic":
        return (extension as Mark).extend({ addPasteRules: () => [] });
      case "link":
        return (extension as Mark).extend({
          // Typing after a link doesn't make it longer.
          inclusive: false,
          addAttributes() {
            return { href: (this.parent!() as Attributes).href! };
          },
          parseHTML: () => [{ tag: "a[href]", getAttrs: (element: HTMLElement) => (safeLink(element.getAttribute("href")!) ? null : false) }],
        });
      default:
        return extension;
    }
  });

  return [...changed, Callout, image(options), youtube(options), file(options), reference(options)];
}
