/** The editor writes what the server saves and the page shows. This holds the three together. */
import { lessonSchema } from "@patria/platform-kit/parts/lesson-editor";
import { fileKinds as kitFileKinds } from "@patria/platform-kit/parts/lesson-file";
import { referenceKinds as kitReferenceKinds } from "@patria/platform-kit/parts/lesson-reference";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { imagePath } from "./address";
import { fileKinds } from "./file-kinds";
import { LessonBlocks } from "./lesson-blocks";
import { emptyLesson, referenceOf, safeLink, storable, videoIdFrom } from "./lesson-json";
import { limits } from "./limits";
import { referenceKinds } from "./reference-kinds";

const schema = lessonSchema({ safeLink, videoIdFrom, referenceOf, imageSrc: imagePath, maxFileBytes: limits.fileBytes });
type Schema = typeof schema;
type Block = ReturnType<Schema["node"]>;

const imageId = "0123456789abcdef0123456789abcdef";
const href = "https://git-scm.com/";

/** What the editor's content check does when a lesson is opened. */
function opens(body: unknown) {
  const node = schema.nodeFromJSON(body);
  node.check();
  return node;
}

const stored = (body: unknown) => {
  const kept = storable(body);
  if (typeof kept === "string") throw new Error(kept);
  return kept.body;
};

function everyBlockAndMark(): Block {
  const node = (type: string, attrs: object | null, ...content: Block[]) => schema.nodes[type]!.createChecked(attrs, content);
  const words = (value: string, ...marks: string[]) =>
    schema.text(value, marks.map((name) => schema.marks[name]!.create(name === "link" ? { href } : null)));
  const p = (...content: Block[]) => node("paragraph", null, ...content);
  return node(
    "doc",
    null,
    node("heading", { level: 2 }, words("Heading")),
    node("heading", { level: 3 }, words("Small heading")),
    p(words("plain "), words("bold", "bold"), words("italic", "italic"), words("code", "code"), words("link", "link"), words("all", "bold", "italic", "code", "link"), node("hardBreak", null), words("next line")),
    node("bulletList", null, node("listItem", null, p(words("point")), node("bulletList", null, node("listItem", null, p(words("inner")))))),
    node("orderedList", { start: 3 }, node("listItem", null, p(words("step")))),
    node("codeBlock", null, words("git add .\ngit status")),
    node("callout", null, words("Watch out")),
    node("image", { id: imageId, alt: "A cat", caption: "On a roof", width: 800, height: 600 }),
    node("image", { id: imageId, alt: "", width: null, height: null }),
    node("youtube", { videoId: "dQw4w9WgXcQ" }),
    node("file", { id: imageId, name: "Git cheat sheet", kind: "pdf", bytes: 184_320 }),
    node("reference", { url: "https://git-scm.com/book", title: "Pro Git", description: "The whole book.", kind: "docs" }),
  );
}

test("one of every block and mark is saved unchanged and shown", () => {
  const doc = everyBlockAndMark();
  doc.check();
  const made = new Set<string>();
  const marked = new Set<string>();
  made.add(doc.type.name);
  doc.descendants((node) => {
    made.add(node.type.name);
    for (const mark of node.marks) marked.add(mark.type.name);
  });
  // A new block or mark in the editor fails here until it is in this lesson.
  expect([...made].sort()).toEqual(Object.keys(schema.nodes).sort());
  expect([...marked].sort()).toEqual(Object.keys(schema.marks).sort());

  const body = doc.toJSON();
  const kept = stored(body);
  expect(kept).toEqual(body);
  expect(opens(kept).toJSON()).toEqual(body);

  const markup = renderToStaticMarkup(createElement(LessonBlocks, { body: kept }));
  expect(markup).not.toContain("be shown");
  for (const tag of ["<h2", "<h3", "<strong", "<em", "<code", "<a ", "<br", "<ul", '<ol dir="auto" start="3"', "<pre", "rounded-leaf", "<img", "<iframe", `href="/files/${imageId}?name=Git%20cheat%20sheet" download=""`, '<a href="https://git-scm.com/book" rel="nofollow noopener noreferrer"']) expect(markup).toContain(tag);
});

test("the kit draws exactly the kinds of file the site stores, and the editor takes each of them", () => {
  expect(Object.keys(kitFileKinds).sort()).toEqual(Object.keys(fileKinds).sort());
  for (const kind of Object.keys(fileKinds)) {
    const body = { type: "doc", content: [{ type: "file", attrs: { id: imageId, name: "Notes", kind, bytes: 1 } }] };
    expect(opens(stored(body)).toJSON()).toEqual(body);
    expect(renderToStaticMarkup(createElement(LessonBlocks, { body: stored(body) }))).toContain(kitFileKinds[kind as keyof typeof kitFileKinds].name);
  }
});

test("the kit draws exactly the kinds of reference the site stores", () => {
  expect(Object.keys(kitReferenceKinds).sort()).toEqual([...referenceKinds].sort());
  for (const kind of referenceKinds) {
    const body = { type: "doc", content: [{ type: "reference", attrs: { url: href, title: "Git", description: "", kind } }] };
    expect(opens(stored(body)).toJSON()).toEqual(body);
    expect(renderToStaticMarkup(createElement(LessonBlocks, { body: stored(body) }))).toContain(kitReferenceKinds[kind].name);
  }
});

test("a picture of an old lesson, without a caption, opens with an empty one and saves as that", () => {
  const old = { type: "doc", content: [{ type: "image", attrs: { id: imageId, alt: "A cat", width: 800, height: 600 } }] };
  const opened = opens(stored(old)).toJSON() as { content: { attrs: object }[] };
  expect(opened.content[0]!.attrs).toEqual({ ...old.content[0]!.attrs, caption: "" });
  expect(renderToStaticMarkup(createElement(LessonBlocks, { body: stored(opened) }))).not.toContain("<figcaption");
});

test("a new lesson opens in the editor", () => {
  opens(emptyLesson);
  opens(stored(emptyLesson));
});

describe("whatever the editor writes, once saved, opens in the editor again", () => {
  // The same lessons on every run.
  let seed = 1;
  const random = (below: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  const texts = ["a", " ", "  ", "\u0000", "\ud83d", "e\u0301", "word "];

  const attrs: Record<string, () => object | null> = {
    heading: () => ({ level: 2 + random(2) }),
    orderedList: () => ({ start: 1 + random(5) }),
    image: () => ({ id: imageId, alt: texts[random(texts.length)]!, caption: texts[random(texts.length)]!, width: 10, height: 10 }),
    youtube: () => ({ videoId: "dQw4w9WgXcQ" }),
    file: () => ({ id: imageId, name: texts[random(texts.length)]!, kind: Object.keys(fileKinds)[random(5)]!, bytes: 1 + random(20_000_000) }),
    reference: () => ({ url: href, title: texts[random(texts.length)]!, description: texts[random(texts.length)]!, kind: referenceKinds[random(6)]! }),
  };

  /** A random lesson the schema allows: the smallest content of each block, and often more. */
  function make(name: string, depth: number, holder = schema.topNodeType): Block {
    const type = schema.nodes[name]!;
    if (name === "text") {
      const marks = Object.values(schema.marks).filter((mark) => holder.allowsMarkType(mark) && random(5) === 0);
      return schema.text(texts[random(texts.length)]!, marks.map((mark) => mark.create(mark.name === "link" ? { href } : null)));
    }
    const content: Block[] = [];
    let match = type.contentMatch;
    for (let i = 0; i < 6; i++) {
      const next = Array.from({ length: match.edgeCount }, (_, edge) => match.edge(edge));
      if (!next.length || (match.validEnd && (depth > 3 || random(3) === 0))) break;
      // Deep down only what ends soon.
      const choices = depth > 3 ? next.filter(({ type }) => ["paragraph", "listItem", "text"].includes(type.name)) : next;
      const pick = (choices.length ? choices : next)[random((choices.length ? choices : next).length)]!;
      content.push(make(pick.type.name, depth + 1, type));
      match = pick.next;
    }
    return type.createAndFill(attrs[name]?.() ?? null, content)!;
  }

  test("in 3,000 random lessons", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const doc = make("doc", 0);
      doc.check();
      doc.descendants((node) => void seen.add(node.type.name));
      const body = doc.toJSON();
      expect(() => opens(stored(body)), JSON.stringify(body)).not.toThrow();
    }
    expect(seen.size).toBe(Object.keys(schema.nodes).length - 1);
    // Takes a second or two alone, much longer while the database tests run beside it.
  }, 60_000);
});
