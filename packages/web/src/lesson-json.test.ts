import { describe, expect, test } from "vitest";
import { emptyLesson, isImageId, isKnownBlock, isVideoId, isVisible, safeLink, storable, videoIdFrom } from "./lesson-json";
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

  test.each(["image", "youtube"])("an %s without attrs", (type) => {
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

describe("empty and images", () => {
  test.each<[string, unknown, boolean]>([
    ["no content", { type: "doc" }, true],
    ["empty blocks", doc(p(), node("bulletList", node("listItem", p())), node("codeBlock"), { type: "hardBreak" }), true],
    ["only white space", doc(p(text("  \n\t\u00a0 "))), true],
    ["a word deep down", doc(node("bulletList", node("listItem", p(text("x"))))), false],
    ["a picture", doc(image()), false],
    ["a video", doc(video()), false],
  ])("%s", (_, body, empty) => {
    expect(stored(body)?.empty).toBe(empty);
  });

  test("each picture once, in reading order", () => {
    expect(stored(doc(node("callout", image({ id: other })), image(), image({ id: other })))?.images).toEqual([other, id]);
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
    expect(["doc", "image", "youtube"].map(isKnownBlock)).toEqual([true, true, true]);
    expect(["mark", "bold", "__proto__", "toString", 5].map(isKnownBlock)).toEqual([false, false, false, false, false]);
  });

  test("a block this version doesn't know counts as something to see", () => {
    expect(isVisible(doc({ type: "paragraph", content: [{ type: "text", text: "\u200b \u2800" }] }))).toBe(false);
    expect(isVisible(doc({ type: "table" }))).toBe(true);
    expect(isVisible({ type: "table" })).toBe(false);
  });
});
