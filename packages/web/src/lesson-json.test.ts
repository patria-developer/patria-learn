import { describe, expect, test } from "vitest";
import { emptyLesson, fileNameOf, isFileSize, isImageId, isKnownBlock, isVideoId, isVisible, referenceOf, safeLink, storable, videoIdFrom } from "./lesson-json";
import { limits } from "./limits";
import { introToGit } from "./ops/intro-to-git";

const doc = (...content: unknown[]) => ({ type: "doc", content });
const text = (value: string, ...marks: unknown[]) => ({ type: "text", text: value, ...(marks.length ? { marks } : {}) });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const node = (type: string, ...content: unknown[]) => ({ type, content });
const id = "0123456789abcdef0123456789abcdef";
const other = "ffffffffffffffffffffffffffffffff";
const image = (attrs: object = {}) => ({ type: "image", attrs: { id, alt: "A cat", width: 800, height: 600, ...attrs } });
const video = (videoId: unknown = "dQw4w9WgXcQ") => ({ type: "youtube", attrs: { videoId } });
const fileId = "abcdef0123456789abcdef0123456789";
const file = (attrs: object = {}) => ({ type: "file", attrs: { id: fileId, name: "Lembar kerja", kind: "pdf", bytes: 2048, ...attrs } });
const reference = (attrs: object = {}) => ({ type: "reference", attrs: { url: "https://git-scm.com/book", title: "Pro Git", description: "The whole book.", kind: "docs", ...attrs } });
/** What goes into the database. */
const stored = (body: unknown) => {
  const result = storable(body);
  return typeof result === "string" ? undefined : result;
};
const kept = (body: unknown) => stored(body)?.body;
/** The same as after the trip from a browser. */
const sent = <T>(value: T): T => JSON.parse(JSON.stringify(value));

test("every block and mark of the editor passes unchanged", () => {
  const item = node("listItem", p(text("item")), node("bulletList", node("listItem", p(text("deeper")))));
  const body = doc(
    p(text("plain "), text("bold", { type: "bold" }), text("italic", { type: "italic" }), text("code", { type: "code" }), { type: "hardBreak" }, text("link", { type: "link", attrs: { href: "https://git-scm.com/" } }, { type: "bold" })),
    { type: "paragraph" },
    { type: "heading", attrs: { level: 2 }, content: [text("Two")] },
    { type: "heading", attrs: { level: 3 }, content: [text("Three")] },
    node("bulletList", item),
    { type: "orderedList", attrs: { start: 3 }, content: [item] },
    node("codeBlock", text("git add .\n\tgit status  ")),
    node("callout", text("Watch out")),
    image(),
    image({ alt: "" }),
    image({ caption: "A cat on a roof" }),
    image({ alt: "", caption: "قطة على السطح" }),
    image({ caption: "" }),
    video(),
    file(),
    file({ kind: "docx", name: "الواجب الأول", bytes: 1 }),
    file({ kind: "txt", name: "" }),
    file({ kind: "md", bytes: limits.fileBytes }),
    file({ kind: "csv", name: "nilai 🎉.csv" }),
    node("bulletList", node("listItem", file())),
    reference(),
    reference({ title: "", description: "" }),
    reference({ kind: "tool", title: "لعبة الفروع", description: "🎉" }),
    node("bulletList", node("listItem", reference())),
  );
  expect(kept(sent(body))).toEqual(body);
});

test.each(introToGit.chapters.flatMap((chapter) => chapter.lessons))("Intro to Git's '$title' passes unchanged", ({ body }) => {
  expect(storable(sent(body))).toEqual({ body: sent(body), empty: false, images: [] });
});

describe("what is not a lesson", () => {
  test.each([null, undefined, "text", 3, true, [], [doc()], {}, { type: "paragraph" }, { content: [] }, { type: "DOC" }])("%j", (body) => {
    expect(storable(body)).toBe("not-a-lesson");
  });

  const names = ["iframe", "html", "table", "Paragraph", "__proto__", "constructor", "toString", "hasOwnProperty", ""];
  /** Deep down, where a check of only the top would miss it. */
  const deep = (inner: unknown) => doc(p(text("fine")), node("bulletList", node("listItem", node("callout", inner))));

  test.each(names)("a block of type %j", (type) => {
    expect(storable(deep({ type }))).toBe("not-a-lesson");
    expect(storable(doc({ type }))).toBe("not-a-lesson");
  });

  test.each(names)("a mark of type %j", (type) => {
    expect(storable(deep(text("x", { type: "bold" }, { type })))).toBe("not-a-lesson");
  });

  test.each([{}, { type: 5 }, { type: null }, null, "bold"])("a mark that is %j", (mark) => {
    expect(storable(deep(text("x", mark)))).toBe("not-a-lesson");
  });

  test.each([null, 5, "text", [], {}, { type: 5 }, { type: ["paragraph"] }])("a child that is %j", (child) => {
    expect(storable(deep(child))).toBe("not-a-lesson");
  });

  test.each(["", "abc", "dQw4w9WgXcQ\"", "dQw4w9WgXc", "dQw4w9WgXcQQ", "dQw4w9Wg XQ", "https://youtu.be/dQw4w9WgXcQ", 12345678901, null, undefined, { toString: () => "dQw4w9WgXcQ" }])("a video with id %j", (videoId) => {
    expect(storable(deep({ type: "youtube", attrs: { videoId } }))).toBe("not-a-lesson");
  });

  test.each(["", "../" + id, id.toUpperCase(), id.slice(1), `${id}0`, `g${id.slice(1)}`, `${id}\n`, "https://evil.example/x.png", 5, null, undefined])("a picture with id %j", (wrong) => {
    expect(storable(deep(image({ id: wrong })))).toBe("not-a-lesson");
  });

  test.each(["", "../" + fileId, fileId.toUpperCase(), fileId.slice(1), `${fileId}0`, `g${fileId.slice(1)}`, `${fileId}\n`, `${fileId}?name=x`, "https://evil.example/x.pdf", 5, null, undefined, [fileId], { toString: () => fileId }])(
    "a file with id %j",
    (wrong) => {
      expect(storable(deep(file({ id: wrong })))).toBe("not-a-lesson");
      expect(storable(doc(file({ id: wrong })))).toBe("not-a-lesson");
    },
  );

  test.each(["", "PDF", "Pdf", " pdf", "pdf ", ".pdf", "doc", "docm", "pptx", "xlsx", "exe", "html", "svg", "zip", "epub", "image", "__proto__", "constructor", "toString", "hasOwnProperty", 5, true, null, undefined, ["pdf"], { pdf: 1 }])(
    "a file of kind %j",
    (kind) => {
      expect(storable(deep(file({ kind })))).toBe("not-a-lesson");
      expect(storable(doc(file({ kind })))).toBe("not-a-lesson");
    },
  );

  test.each([0, -1, -2048, 0.5, 1.5, 2048.000001, limits.fileBytes + 1, limits.fileBytes * 2, 1e21, Number.MAX_SAFE_INTEGER, NaN, Infinity, -Infinity, "2048", "", true, null, undefined, [2048], { valueOf: () => 2048 }])(
    "a file of %j bytes",
    (bytes) => {
      expect(storable(deep(file({ bytes })))).toBe("not-a-lesson");
      expect(storable(doc(file({ bytes })))).toBe("not-a-lesson");
    },
  );

  test("a file whose id, kind or size is missing", () => {
    for (const missing of ["id", "kind", "bytes"]) {
      const { [missing]: _, ...attrs } = file().attrs as Record<string, unknown>;
      expect(storable(doc({ type: "file", attrs })), missing).toBe("not-a-lesson");
    }
  });

  test.each(["image", "youtube", "file", "reference"])("an %s without attrs", (type) => {
    expect(storable(doc({ type }))).toBe("not-a-lesson");
    expect(storable(doc({ type, attrs: null }))).toBe("not-a-lesson");
  });
});

/** The editor doesn't open a document, a list or a list item with nothing in it (spec §4 and §7, case 10). */
describe("nothing that is kept has an empty doc, list or list item", () => {
  const item = node("listItem", p(text("x")));
  test.each<[string, unknown, unknown]>([
    ["a document with no blocks", doc(), emptyLesson],
    ["a document without content", { type: "doc" }, emptyLesson],
    ["a document whose content is no list", { type: "doc", content: "x" }, emptyLesson],
    ["a document with only an empty list", doc(node("bulletList")), emptyLesson],
    ["empty lists", doc(p(), node("bulletList"), { type: "orderedList" }), doc(p())],
    ["an empty list item", doc(node("bulletList", node("listItem"), item)), doc(node("bulletList", item))],
    ["an item with only a text without letters", doc(p(), node("orderedList", node("listItem", text("\0")))), doc(p())],
    ["empty lists inside lists", doc(node("bulletList", node("listItem", node("orderedList", node("listItem", node("bulletList")))))), emptyLesson],
  ])("%s", (_, body, result) => {
    expect(kept(body)).toEqual(result);
  });

  test("whatever is put together", () => {
    const types = ["doc", "paragraph", "bulletList", "orderedList", "listItem", "callout", "codeBlock", "heading"];
    // The same trees on every run.
    let seed = 1;
    const random = (below: number) => (seed = (seed * 48_271) % 2_147_483_647) % below;
    const tree = (depth: number): unknown => {
      if (depth > 4) return text(random(2) ? "x" : "");
      const content = Array.from({ length: random(3) }, () => tree(depth + 1));
      return { type: types[1 + random(types.length - 1)], ...(random(4) ? { content } : {}) };
    };
    for (let run = 0; run < 2000; run++) {
      const body = doc(...Array.from({ length: random(3) }, () => tree(0)));
      const check = (at: { type?: string; content?: unknown[] }) => {
        if (["doc", "bulletList", "orderedList", "listItem"].includes(at.type!)) expect(at.content?.length, JSON.stringify(body)).toBeGreaterThan(0);
        for (const child of at.content ?? []) check(child as typeof at);
      };
      check(kept(body) as { type: string });
    }
  });
});

describe("only what is needed is kept", () => {
  test("extra attributes and extra keys are left out", () => {
    const body = {
      type: "doc",
      onload: "x",
      attrs: { dir: "rtl" },
      content: [
        { type: "paragraph", attrs: { style: "x" }, text: "not a text node", html: "<b>", content: [text("a", { type: "bold", attrs: { class: "x" }, extra: 1 })] },
        { type: "heading", attrs: { level: 2, id: "x" }, content: [] },
        { type: "codeBlock", attrs: { language: "js" } },
        { type: "orderedList", attrs: { start: 1, type: "a" }, content: [node("listItem", p())] },
        image({ src: "https://evil.example/x.png", onerror: "x" }),
        { type: "youtube", attrs: { videoId: "dQw4w9WgXcQ", src: "https://evil.example" } },
        p(text("b", { type: "link", attrs: { href: "https://a.example/", target: "_self", rel: "", onclick: "x" } })),
        { ...file({ href: "https://evil.example/x.exe", src: "x", type: "text/html", download: "x.exe", width: 1, height: 1, alt: "x", caption: "x", onclick: "x" }), content: [], text: "x", marks: [] },
        reference({ href: "https://evil.example", target: "_blank", onclick: "x" }),
      ],
    };
    expect(kept(body)).toEqual(
      doc(
        p(text("a", { type: "bold" })),
        { type: "heading", attrs: { level: 2 }, content: [] },
        { type: "codeBlock" },
        { type: "orderedList", attrs: { start: 1 }, content: [node("listItem", p())] },
        image(),
        video(),
        p(text("b", { type: "link", attrs: { href: "https://a.example/" } })),
        { ...file(), content: [], marks: [] },
        reference(),
      ),
    );
  });

  test("an attribute that is a list or an object is left out", () => {
    expect(kept(doc({ type: "heading", attrs: { level: { n: 2 } } }, image({ alt: ["a"], width: {} })))).toEqual(doc({ type: "heading" }, { type: "image", attrs: { id, height: 600 } }));
  });

  test("__proto__ brings nothing in and changes no other object", () => {
    const body = JSON.parse(`{"type":"doc","__proto__":{"polluted":1},"content":[{"type":"heading","__proto__":{"polluted":1},"attrs":{"__proto__":{"level":3,"polluted":1},"constructor":{"prototype":{"polluted":1}}}}]}`);
    expect(JSON.stringify(kept(body))).toBe('{"type":"doc","content":[{"type":"heading"}]}');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  test("an attribute that is only inherited is left out", () => {
    expect(kept(doc({ type: "heading", attrs: Object.create({ level: 3 }) }))).toEqual(doc({ type: "heading" }));
  });

  test("NUL and half an emoji are removed, however deep", () => {
    const dirty = "a\0b\ud83d😀";
    const body = doc(node("bulletList", node("listItem", p(text(dirty, { type: "link", attrs: { href: `https://a.example/${dirty}` } })))), node("codeBlock", text(dirty)), image({ alt: dirty }));
    const result = kept(body);
    expect(result).toEqual(doc(node("bulletList", node("listItem", p(text("ab😀", { type: "link", attrs: { href: "https://a.example/ab😀" } })))), node("codeBlock", text("ab😀")), image({ alt: "ab😀" })));
    expect(JSON.stringify(result)).not.toMatch(/\\u0000|\\ud[89a-f]/i);
  });

  test("a text with no letters left is dropped, since the editor can't open one", () => {
    expect(kept(doc(p(text(""), text("\0"), { type: "text" }, { type: "text", text: 5 }, text("x"), text("\ud800"))))).toEqual(doc(p(text("x"))));
    expect(storable(doc(p(text("\0"))))).toEqual({ body: doc(p()), empty: true, images: [] });
  });
});

describe("a picture's caption", () => {
  const captionAfter = (caption: unknown) => (kept(doc(image({ caption }))) as { content: { attrs: Record<string, unknown> }[] }).content[0]!.attrs;

  test("an old lesson, without one, is stored as it is", () => {
    expect(captionAfter(undefined)).not.toHaveProperty("caption");
    expect(kept(sent(doc(image())))).toEqual(doc(image()));
  });

  test.each([null, 3, true, ["a"], { toString: 1 }])("%j is left out, and the picture stays", (caption) => {
    expect(captionAfter(caption)).toEqual({ id, alt: "A cat", width: 800, height: 600 });
  });

  test.each([
    ["  A cat \n\r\t on\u2028a\u0007roof ", "A cat on a roof"],
    ["a\0b\ud83d😀", "ab😀"],
    [" \n\u200b ", ""],
    ["<script>alert(1)</script>", "<script>alert(1)</script>"],
  ])("%j is stored as %j", (caption, stored) => {
    expect(captionAfter(caption).caption).toBe(stored);
  });

  test("500 letters fit, and what is over is cut off without leaving half an emoji", () => {
    expect(limits.caption).toBe(500);
    expect(captionAfter("x".repeat(500)).caption).toBe("x".repeat(500));
    expect(captionAfter("x".repeat(150_000)).caption).toBe("x".repeat(500));
    expect(captionAfter(`${"x".repeat(499)}😀`).caption).toBe("x".repeat(499));
    expect(captionAfter(`${"x".repeat(499)} y`).caption).toBe("x".repeat(499));
  });
});

describe("a file", () => {
  const attrsAfter = (attrs: object) => (kept(doc(file(attrs))) as { content: { attrs: Record<string, unknown> }[] }).content[0]!.attrs;

  test("exactly its id, name, kind and size are stored", () => {
    expect(attrsAfter({ extra: 1, href: "https://evil.example" })).toEqual({ id: fileId, name: "Lembar kerja", kind: "pdf", bytes: 2048 });
    expect(Object.keys(attrsAfter({})).sort()).toEqual(["bytes", "id", "kind", "name"]);
  });

  test.each(["pdf", "docx", "txt", "md", "csv"])("a %s is stored as one", (kind) => {
    expect(attrsAfter({ kind }).kind).toBe(kind);
  });

  test.each([1, 2, 999, 2048, 19_999_999, limits.fileBytes])("%i bytes is a size a file can have", (bytes) => {
    expect(attrsAfter({ bytes }).bytes).toBe(bytes);
    expect(isFileSize(bytes)).toBe(true);
  });

  test("the size is a whole number above nothing and up to the largest file", () => {
    expect(limits.fileBytes).toBe(20_000_000);
    for (const wrong of [0, -1, 0.5, limits.fileBytes + 1, NaN, Infinity, "2048", null, undefined, [1], true]) expect(isFileSize(wrong), String(wrong)).toBe(false);
  });

  test.each([
    ["  Lembar \n\r\t kerja\u2028satu\u0007dua ", "Lembar kerja satu dua"],
    ["a\0b\ud83d😀", "ab😀"],
    [" \n\u200b ", ""],
    ["", ""],
    ["<script>alert(1)</script>.pdf", "<script>alert(1)</script>.pdf"],
    ["../../etc/passwd", "../../etc/passwd"],
    ["الواجب الأول", "الواجب الأول"],
    ["e\u0301", "é"],
  ])("the name %j is stored as %j", (name, stored) => {
    expect(attrsAfter({ name }).name).toBe(stored);
    expect(fileNameOf(name)).toBe(stored);
  });

  test.each([undefined, null, 3, true, ["a"], { toString: () => "a" }])("a name of %j is stored as an empty one, and the file stays", (name) => {
    expect(attrsAfter({ name })).toEqual({ id: fileId, name: "", kind: "pdf", bytes: 2048 });
    expect(fileNameOf(name)).toBeUndefined();
  });

  test("a file without a name gets an empty one", () => {
    expect(kept(doc({ type: "file", attrs: { id: fileId, kind: "csv", bytes: 9 } }))).toEqual(doc(file({ name: "", kind: "csv", bytes: 9 })));
  });

  test("120 letters fit in a name, and what is over is cut off without leaving half an emoji or a space", () => {
    expect(limits.title).toBe(120);
    expect(attrsAfter({ name: "x".repeat(120) }).name).toBe("x".repeat(120));
    expect(attrsAfter({ name: "x".repeat(150_000) }).name).toBe("x".repeat(120));
    expect(attrsAfter({ name: `${"x".repeat(119)}😀` }).name).toBe("x".repeat(119));
    expect(attrsAfter({ name: `${"x".repeat(119)} y` }).name).toBe("x".repeat(119));
    expect(attrsAfter({ name: `${" ".repeat(500)}${"x".repeat(121)}` }).name).toBe("x".repeat(120));
  });

  test("storing what was stored changes nothing", () => {
    const once = kept(doc(file({ name: `  ${"x".repeat(119)}😀\n`, extra: 1 })));
    expect(kept(sent(once))).toEqual(once);
  });
});

describe("a card that leads to another site", () => {
  const refused = (attrs: object) => {
    expect(storable(sent(doc(reference(attrs))))).toBe("not-a-lesson");
    expect(storable(sent(doc(node("bulletList", node("listItem", reference(attrs))))))).toBe("not-a-lesson");
  };

  test.each([
    "javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "data:text/html,x", "vbscript:x", "file:///etc/passwd", "ftp://a.example/", "blob:https://a.example/x",
    "mailto:a@b.example", "https://bank.com@evil.example/", "https://a:b@evil.example/", "/courses/1", "//evil.example", "git-scm.com", "https://", "", " ", 5, null, true, ["https://a.example/"], { href: "https://a.example/" },
  ])("never leads to %j", (url) => refused({ url }));

  test("without an address, or without a kind we know, it isn't stored", () => {
    for (const kind of ["link", "Docs", "constructor", "__proto__", "", 1, null, ["docs"]]) refused({ kind });
    for (const missing of ["url", "kind"]) refused({ [missing]: undefined });
  });

  test.each([
    ["title", "https://github.com/git"],
    ["title", "https://git\u200bhub.com"],
    ["description", "Get it from https://github.com/git"],
    ["description", "www.github.com"],
  ])("a %s of %j can't stand on a card that leads to another site", (name, words) => {
    refused({ url: "https://evil.example/", [name]: words });
    // On a card that does lead there, the same words are true.
    expect(kept(doc(reference({ url: "https://github.com/", [name]: words })))).toEqual(doc(reference({ url: "https://github.com/", [name]: words })));
  });

  test.each([
    ["ASP.NET", "https://learn.microsoft.com/aspnet/core"],
    ["Socket.IO", "https://github.com/socketio/socket.io"],
    ["Draw.io", "https://app.diagrams.net/"],
    ["Sign in at github.com", "https://evil.example/"],
  ])("%j is a name or a sentence, so a card that leads to %s may have it", (title, url) => {
    expect(kept(doc(reference({ url, title, description: title })))).toEqual(doc(reference({ url, title, description: title })));
  });

  test("the address is stored as a browser reads it, and one over 2,000 letters is refused", () => {
    expect(referenceOf(reference({ url: "  HTTPS://Git-SCM.com/a b?q=ü#x " }).attrs)?.url).toBe("https://git-scm.com/a%20b?q=%C3%BC#x");
    const long = (letters: number) => `https://a.example/${"x".repeat(letters - 18)}`;
    expect(referenceOf(reference({ url: long(2000) }).attrs)?.url).toHaveLength(2000);
    refused({ url: long(2001) });
    // Counted as it is stored: each of these letters takes six there.
    refused({ url: `https://a.example/${"ü".repeat(400)}` });
  });

  test("its words are one line, and what is over the limit is cut off without leaving half an emoji", () => {
    const { title, description } = referenceOf(reference({ title: `  a\n\tb${"x".repeat(116)}😀`, description: `${"y".repeat(499)}😀` }).attrs)!;
    expect(title).toBe(`a b${"x".repeat(116)}`);
    expect(description).toBe("y".repeat(499));
  });

  test("words that aren't text are left out, and the card stays", () => {
    expect(kept(doc(reference({ title: 5, description: ["x"] })))).toEqual(doc(reference({ title: "", description: "" })));
  });

  test("storing what was stored changes nothing", () => {
    const once = kept(doc(reference({ url: "https://a.example/ü", title: ` ${"x".repeat(119)}😀 `, extra: 1 })));
    expect(kept(once)).toEqual(once);
  });

  test("a lesson with only a card isn't empty, and a card is no upload", () => {
    expect(storable(doc(reference({ id: fileId })))).toEqual({ body: doc(reference()), empty: false, images: [] });
    expect(isVisible(doc(reference()))).toBe(true);
  });

  test("what isn't a card at all", () => {
    for (const nothing of [undefined, null, 5, "https://a.example/", [], {}]) expect(referenceOf(nothing)).toBeUndefined();
  });
});

describe("empty and images", () => {
  test.each<[string, unknown, boolean]>([
    ["no content", { type: "doc" }, true],
    ["empty blocks", doc(p(), node("bulletList", node("listItem", p())), node("codeBlock"), { type: "hardBreak" }), true],
    ["only white space", doc(p(text("  \n\t\u00a0 "))), true],
    ["a word deep down", doc(node("bulletList", node("listItem", p(text("x"))))), false],
    ["a picture", doc(image()), false],
    ["a video", doc(video()), false],
    ["a file", doc(file()), false],
    ["a file without a name", doc(file({ name: "" })), false],
    ["a file deep down", doc(node("bulletList", node("listItem", file({ kind: "csv" })))), false],
  ])("%s", (_, body, empty) => {
    expect(stored(body)?.empty).toBe(empty);
  });

  test("each picture once, in reading order", () => {
    expect(stored(doc(node("callout", image({ id: other })), image(), image({ id: other })))?.images).toEqual([other, id]);
  });

  test("a lesson with only a file shows that file", () => {
    expect(storable(doc(file()))).toEqual({ body: doc(file()), empty: false, images: [fileId] });
    expect(isVisible(doc(file()))).toBe(true);
    expect(isVisible(doc(p(), file({ name: "" })))).toBe(true);
  });

  test("each file once, together with the pictures, in reading order", () => {
    const body = doc(file(), image(), node("bulletList", node("listItem", file({ id: other, kind: "docx" }))), file({ name: "The same file again" }), image({ id: other }), image());
    expect(stored(body)?.images).toEqual([fileId, id, other]);
  });

  test("an id in a block that is neither a picture nor a file shows nothing", () => {
    expect(stored(doc({ type: "paragraph", attrs: { id: fileId } }, { type: "youtube", attrs: { videoId: "dQw4w9WgXcQ", id: fileId } }, p(text(fileId))))?.images).toEqual([]);
  });
});

describe("limits", () => {
  const nested = (levels: number) => {
    let inner: unknown = p();
    for (let i = 1; i < levels; i++) inner = node("callout", inner);
    return doc(inner);
  };

  test("blocks 50 deep fit, 51 don't", () => {
    expect(limits.lessonDepth).toBe(50);
    expect(stored(nested(50))).toBeDefined();
    expect(storable(nested(51))).toBe("not-a-lesson");
  });

  test("100,000 deep is refused, not a crash", () => {
    expect(storable(nested(100_000))).toBe("not-a-lesson");
  });

  const size = (body: unknown) => Buffer.byteLength(JSON.stringify(body));
  test.each(["x", "é", "😀", "\n"])("200,000 bytes fit and one more doesn't, filled with %j", (sign) => {
    expect(limits.lessonBytes).toBe(200_000);
    const around = size(doc(p(text(""))));
    const each = size(sign) - 2;
    const filled = sign.repeat(Math.floor((200_000 - around) / each));
    const full = filled + "x".repeat(200_000 - around - size(filled) + 2);
    expect(size(doc(p(text(full))))).toBe(200_000);
    expect(stored(doc(p(text(full))))).toBeDefined();
    expect(storable(doc(p(text(`${full}x`))))).toBe("too-long");
  });

  test("the limit counts what is stored, not what is left out", () => {
    expect(stored({ ...doc(p(text("x"))), junk: "j".repeat(300_000) })).toBeDefined();
  });
});

describe("the id in a video's address", () => {
  const video = "dQw4w9WgXcQ";
  test.each([
    `https://youtu.be/${video}`, `https://youtu.be/${video}?t=30`, `https://www.youtube.com/watch?v=${video}&list=x`, `http://youtube.com/watch?v=${video}`,
    `https://m.youtube.com/watch?v=${video}`, `https://music.youtube.com/watch?v=${video}`, `https://www.youtube.com/embed/${video}`, `https://youtube.com/shorts/${video}`,
    `https://www.youtube.com/live/${video}?feature=share`, `https://www.youtube-nocookie.com/embed/${video}`, `  https://youtu.be/${video}\n`, `HTTPS://WWW.YOUTUBE.COM/watch?v=${video}`,
  ])("is found in %j", (address) => {
    expect(videoIdFrom(address)).toBe(video);
  });

  test.each([
    "", video, `youtu.be/${video}`, `ftp://youtu.be/${video}`, `javascript://youtu.be/${video}`, `https://evil.example/watch?v=${video}`,
    `https://youtube.com.evil.example/watch?v=${video}`, `https://evilyoutube.com/watch?v=${video}`, `https://youtu.be.evil.example/${video}`,
    "https://www.youtube.com/watch", "https://www.youtube.com/watch?v=short", `https://www.youtube.com/watch?v=${video}x`, `https://www.youtube.com/channel/${video}`,
    `https://www.youtube.com/?v=${video}`, "https://youtu.be/", 'https://youtu.be/dQw4w9WgXc"',
  ])("is not found in %j", (address) => {
    expect(videoIdFrom(address)).toBeUndefined();
  });
});

test("a new lesson is stored as it is, and counts as empty", () => {
  expect(storable(sent(emptyLesson))).toEqual({ body: emptyLesson, empty: true, images: [] });
});

describe("the small checks", () => {
  test("ids", () => {
    expect([isVideoId("dQw4w9WgXcQ"), isVideoId("_-_-_-_-_-_"), isVideoId('dQw4w9WgXc"'), isVideoId(undefined)]).toEqual([true, true, false, false]);
    expect([isImageId(id), isImageId(id.toUpperCase()), isImageId(`x${id}`), isImageId([id])]).toEqual([true, false, false, false]);
  });

  test.each<[unknown, string | undefined]>([
    ["https://git-scm.com", "https://git-scm.com/"],
    ["mailto:a@example.com", "mailto:a@example.com"],
    ["https://bank.example@evil.example/", undefined],
    ["https://:secret@evil.example/", undefined],
    ["javascript:alert(1)", undefined],
    ["ftp://example.com", undefined],
    ["//evil.example", undefined],
    [null, undefined],
  ])("a link to %j leads to %j", (value, href) => {
    expect(safeLink(value)).toBe(href);
  });

  test("known blocks are only the ones in the list", () => {
    expect(["doc", "image", "youtube", "file", "reference"].map(isKnownBlock)).toEqual([true, true, true, true, true]);
    expect(["mark", "bold", "__proto__", "toString", 5].map(isKnownBlock)).toEqual([false, false, false, false, false]);
  });

  test("a block this version doesn't know counts as something to see", () => {
    expect(isVisible(doc({ type: "paragraph", content: [{ type: "text", text: "\u200b \u2800" }] }))).toBe(false);
    expect(isVisible(doc({ type: "table" }))).toBe(true);
    expect(isVisible({ type: "table" })).toBe(false);
  });
});
