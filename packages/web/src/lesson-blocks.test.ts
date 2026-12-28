import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { LessonBlocks, lessonParts } from "./lesson-blocks";

const show = (body: unknown) => html(h(LessonBlocks, { body }));
const text = (markup: string) => markup.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const tags = (markup: string) => [...markup.matchAll(/<([a-z0-9]+)\b/g)].map((match) => match[1]);
const doc = (...content: unknown[]) => ({ type: "doc", content });
const words = (value: string, ...marks: unknown[]) => ({ type: "text", text: value, marks });
const node = (type: string, ...content: unknown[]) => ({ type, content });
const p = (...content: unknown[]) => node("paragraph", ...content);
const link = (href: unknown) => ({ type: "link", attrs: { href } });
const notice = "This part can't be shown yet.";
const empty = "This lesson is empty.";

describe("blocks and marks", () => {
  test("each block is its own element", () => {
    const item = node("listItem", p(words("item")));
    const body = doc(p(words("one"), { type: "hardBreak" }, words("two")), node("bulletList", item), node("orderedList", item), node("codeBlock", words("git add .\ngit status")));
    const markup = show(body);
    expect(tags(markup).filter((tag) => tag !== "div")).toEqual(["p", "br", "ul", "li", "p", "ol", "li", "p", "pre", "code"]);
    expect(markup).toContain("<code>git add .\ngit status</code>");
  });

  test("a line break in a code block is a new line", () => {
    expect(show(doc(node("codeBlock", words("a"), { type: "hardBreak" }, words("b"))))).toContain("<code>a\nb</code>");
  });

  test("a numbered list starts where it says", () => {
    const list = (start: unknown) => show(doc({ type: "orderedList", attrs: { start }, content: [node("listItem", p(words("a")))] }));
    expect(list(3)).toContain('start="3"');
    for (const wrong of ["x", 1.5, {}, { toString: 1 }]) expect(list(wrong)).not.toContain("start=");
  });

  test("a callout holds its words", () => {
    const markup = show(doc(node("callout", words("Watch out"))));
    expect(markup).toContain("rounded-leaf");
    expect(text(markup)).toBe("Watch out");
  });

  test("bold, italic and code", () => {
    const markup = show(doc(p(words("b", { type: "bold" }), words("i", { type: "italic" }), words("c", { type: "code" }))));
    expect(markup).toMatch(/<strong[^>]*>b<\/strong>/);
    expect(markup).toMatch(/<em[^>]*>i<\/em>/);
    expect(markup).toMatch(/<code[^>]*>c<\/code>/);
  });

  test("code keeps its other marks around it", () => {
    expect(show(doc(p(words("c", { type: "bold" }, { type: "code" }))))).toMatch(/<strong[^>]*><code[^>]*>c<\/code><\/strong>/);
  });

  test.each([[1, "h2"], [2, "h2"], [3, "h3"], [6, "h3"], ["x", "h2"], [undefined, "h2"], [{ toString: 1 }, "h2"]])("a heading of level %s is an %s", (level, tag) => {
    expect(tags(show(doc({ type: "heading", attrs: { level }, content: [words("T")] })))).toContain(tag);
  });
});

describe("lines take the room they take in the editor", () => {
  const br = { type: "hardBreak" };

  test("a break at the end of a line is doubled, or it would have no height", () => {
    const breaks = (...content: unknown[]) => tags(show(doc(p(...content)))).filter((tag) => tag === "br").length;
    expect(breaks(words("a"), br)).toBe(2);
    expect(breaks(words("a"), br, words("b"))).toBe(1);
  });

  test("empty lines stay between blocks, and not at the end", () => {
    expect(tags(show(doc(p(words("a")), p(), p(words("b")), p(), p()))).filter((tag) => tag === "p")).toHaveLength(3);
  });
});

describe("links", () => {
  test.each(["https://git-scm.com/", "http://example.com/", "mailto:a@example.com"])("%s is a link", (href) => {
    const markup = show(doc(p(words("here", link(href)))));
    expect(markup).toContain(`href="${href}"`);
    expect(markup).toContain('rel="nofollow noopener noreferrer"');
  });

  test("two link marks make one link, the first that is safe", () => {
    const markup = show(doc(p(words("here", link("javascript:1"), link("https://a.example/"), link("https://b.example/")))));
    expect(markup.match(/<a /g)).toHaveLength(1);
    expect(markup).toContain('href="https://a.example/"');
  });

  test.each(["javascript:alert(1)", "data:text/html,<script>", "JaVaScRiPt:alert(1)", "java\tscript:alert(1)", " javascript:alert(1)", "/relative", "", 7, null])(
    "%j leaves only the words",
    (href) => {
      const markup = show(doc(p(words("here", link(href)))));
      expect(tags(markup)).not.toContain("a");
      expect(text(markup)).toBe("here");
    },
  );
});

describe("pictures and videos", () => {
  const id = "0123456789abcdef0123456789abcdef";
  const image = (attrs: unknown) => show(doc({ type: "image", attrs }));

  test("a picture comes from /images, with its size and description", () => {
    const markup = image({ id, alt: "A cat", width: 800, height: 600 });
    expect(markup).toContain(`src="/images/${id}"`);
    expect(markup).toContain('alt="A cat"');
    expect(markup).toContain('width="800"');
    expect(markup).toContain('height="600"');
    expect(markup).toContain('loading="lazy"');
  });

  test("a caption stands under the picture, in a figure, and takes its direction from its words", () => {
    const markup = image({ id, alt: "A cat", caption: "قطة على السطح" });
    expect(tags(markup).filter((tag) => tag !== "div")).toEqual(["figure", "img", "figcaption"]);
    expect(markup).toMatch(/<figcaption dir="auto"[^>]*>قطة على السطح<\/figcaption>/);
  });

  test.each([undefined, null, "", "  \n ", "\u200b", 3, ["x"], { toString: 1 }])("a caption of %j is none", (caption) => {
    const markup = image({ id, alt: "A cat", caption });
    expect(tags(markup)).toContain("img");
    expect(tags(markup)).not.toContain("figure");
    expect(tags(markup)).not.toContain("figcaption");
  });

  test("a caption is only words, on one line, and never over the limit", () => {
    const markup = image({ id, alt: "A cat", caption: ' <img src=x onerror="a">\n\tb ' });
    expect(tags(markup).filter((tag) => tag === "img")).toHaveLength(1);
    expect(markup).toContain("&lt;img src=x onerror=&quot;a&quot;&gt; b</figcaption>");
    expect(text(image({ id, alt: "", caption: "x".repeat(10_000) }))).toBe("x".repeat(500));
  });

  test.each([undefined, "", null, 3])("a description of %j is an empty one", (alt) => {
    expect(image({ id, alt, width: "1", height: -1 })).toMatch(/<img src="[^"]+" alt="" loading="lazy"/);
  });

  test.each([undefined, null, "", "a/../../api", `${id}0`, "0123456789ABCDEF0123456789ABCDEF", { toString: 1 }])("a picture with the id %j is not shown", (wrong) => {
    const markup = image({ id: wrong, alt: "x" });
    expect(tags(markup)).not.toContain("img");
    expect(text(markup)).toBe(notice);
  });

  test("a video plays from the address without cookies", () => {
    const markup = show(doc({ type: "youtube", attrs: { videoId: "dQw4w9WgXcQ" } }));
    expect(markup).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(markup).toContain('referrerPolicy="strict-origin-when-cross-origin"');
  });

  test.each([undefined, "", 'dQw4w9WgXc"', "../../watch", "https://youtu.be/dQw4w9WgXcQ"])("a video with the id %j is not shown", (videoId) => {
    const markup = show(doc({ type: "youtube", attrs: { videoId } }));
    expect(tags(markup)).not.toContain("iframe");
    expect(text(markup)).toBe(notice);
  });
});

describe("files to download", () => {
  const id = "0123456789abcdef0123456789abcdef";
  const file = (attrs: object) => show(doc({ type: "file", attrs: { id, name: "Lembar kerja", kind: "pdf", bytes: 2048, ...attrs } }));
  const links = (markup: string) => [...markup.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((match) => match[1]!.replace(/&amp;/g, "&"));

  test("a file shows its name, what it is and how large, and a link that downloads it under that name", () => {
    const markup = file({});
    // The letters on the sheet, the name, what it is, and the button.
    expect(text(markup)).toBe("PDF Lembar kerja PDF, 2 KB Download");
    expect(links(markup)).toEqual([`/files/${id}?name=Lembar%20kerja`]);
    expect(markup).toMatch(/<a\b[^>]*\bdownload=""/);
    expect(markup).toContain('aria-label="Download Lembar kerja (PDF, 2 KB)"');
    expect(tags(markup)).not.toContain("iframe");
    expect(tags(markup)).not.toContain("img");
  });

  test.each([
    ["pdf", 1, "PDF Lembar kerja PDF, 1 KB"],
    ["pdf", 840_000, "PDF Lembar kerja PDF, 840 KB"],
    ["docx", 3_200_000, "DOC Lembar kerja Word document, 3.2 MB"],
    ["txt", 999, "TXT Lembar kerja Text, 1 KB"],
    ["md", 20_000_000, "MD Lembar kerja Markdown, 20 MB"],
    ["csv", 1_500_000, "CSV Lembar kerja CSV table, 1.5 MB"],
  ])("a %s of %i bytes says %j", (kind, bytes, card) => {
    expect(text(file({ kind, bytes }))).toBe(`${card} Download`);
  });

  test.each(["a&b=c#d?e/f", "50% done", "الواجب الأول", "宿題 🎉", "notes.exe", "../../etc/passwd", "a+b"])("the name %j is in the link so that it reads back the same", (name) => {
    const [href, ...more] = links(file({ name }));
    expect(more).toEqual([]);
    const address = new URL(href!, "http://site.test");
    expect([address.origin, address.pathname, address.hash]).toEqual(["http://site.test", `/files/${id}`, ""]);
    expect(address.searchParams.get("name")).toBe(name);
  });

  test("the name is only words, on one line, and never over the limit", () => {
    const markup = file({ name: ' <img src=x onerror="a">\n\tb ' });
    expect(tags(markup)).not.toContain("img");
    expect(markup).toContain("&lt;img src=x onerror=&quot;a&quot;&gt; b</p>");
    expect(new URL(links(markup)[0]!, "http://site.test").searchParams.get("name")).toBe('<img src=x onerror="a"> b');
    const long = file({ name: "x".repeat(10_000) });
    expect(text(long)).toBe(`PDF ${"x".repeat(120)} PDF, 2 KB Download`);
    expect(links(long)).toEqual([`/files/${id}?name=${"x".repeat(120)}`]);
  });

  test.each([undefined, null, "", "  \n ", "\u200b", 3, ["x"], { toString: 1 }])("a name of %j shows that there is none, and the link asks for none", (name) => {
    const markup = file({ name });
    expect(text(markup)).toBe("PDF File without a name PDF, 2 KB Download");
    expect(links(markup)).toEqual([`/files/${id}`]);
  });

  test.each<[string, object]>([
    ["no id", { id: undefined }],
    ["an id that is null", { id: null }],
    ["an empty id", { id: "" }],
    ["an id that leads elsewhere", { id: "a/../../api" }],
    ["an id that is too long", { id: `${id}0` }],
    ["an id in capitals", { id: "0123456789ABCDEF0123456789ABCDEF" }],
    ["an address for an id", { id: "https://evil.example/x.exe" }],
    ["a script for an id", { id: "javascript:alert(1)" }],
    ["an id that is an object", { id: { toString: 1 } }],
    ["no kind", { kind: undefined }],
    ["a kind in capitals", { kind: "PDF" }],
    ["a kind lessons don't take", { kind: "exe" }],
    ["a kind of a later version", { kind: "epub" }],
    ["a kind that every object has", { kind: "toString" }],
    ["a kind named __proto__", { kind: "__proto__" }],
    ["a kind that is a list", { kind: ["pdf"] }],
    ["no size", { bytes: undefined }],
    ["a size of nothing", { bytes: 0 }],
    ["a size below nothing", { bytes: -5 }],
    ["half a byte", { bytes: 0.5 }],
    ["a size in letters", { bytes: "2048" }],
    ["a size over the largest file", { bytes: 20_000_001 }],
    ["a size that isn't a number", { bytes: NaN }],
    ["a size without end", { bytes: Infinity }],
  ])("a file with %s is not shown, and has no link", (_, attrs) => {
    const markup = file(attrs);
    expect(text(markup)).toBe(notice);
    expect(tags(markup)).not.toContain("a");
    expect(markup).not.toContain("/files/");
    expect(markup).not.toContain("evil.example");
  });

  test("a file without attrs, or with attrs that are no object, is not shown", () => {
    for (const attrs of [undefined, null, "x", 7, [], true]) {
      const markup = show(doc({ type: "file", attrs }));
      expect(text(markup)).toBe(notice);
      expect(tags(markup)).not.toContain("a");
    }
  });

  test("a lesson with only a file isn't empty, and one inside a list shows too", () => {
    expect(text(file({}))).not.toContain(empty);
    const markup = show(doc(node("bulletList", node("listItem", { type: "file", attrs: { id, name: "In a list", kind: "csv", bytes: 5 } }))));
    expect(text(markup)).toBe("CSV In a list CSV table, 1 KB Download");
  });
});

describe("cards that lead to another site", () => {
  const card = (attrs: object) => show(doc({ type: "reference", attrs: { url: "https://www.git-scm.com/book", title: "Pro Git", description: "The whole book.", kind: "docs", ...attrs } }));
  const links = (markup: string) => [...markup.matchAll(/<a href="([^"]*)"/g)].map((match) => match[1]);

  test("a card is one link, with its words, what it is and the site it leads to", () => {
    const markup = card({});
    expect(links(markup)).toEqual(["https://www.git-scm.com/book"]);
    expect(markup).toContain('rel="nofollow noopener noreferrer"');
    // The site for the screen, the whole address for paper.
    expect(text(markup)).toBe("Pro Git The whole book. Documentation, git-scm.com https://www.git-scm.com/book");
  });

  test("who hears only the link hears what it is and where it leads too", () => {
    const markup = card({});
    const id = /<a [^>]*aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(id).toBeTruthy();
    expect(text(markup.slice(markup.indexOf(`id="${id}"`) - 3))).toContain("Documentation, git-scm.com");
    // Each card has its own.
    const two = show(doc(...["a", "b"].map((site) => ({ type: "reference", attrs: { url: `https://${site}.example/`, title: site, description: "", kind: "tool" } }))));
    expect(new Set([...two.matchAll(/aria-describedby="([^"]+)"/g)].map((match) => match[1])).size).toBe(2);
  });

  test("without a title the site is the link, and without a description there is no empty line", () => {
    const markup = card({ title: "", description: "" });
    expect(text(markup)).toBe("git-scm.com Documentation, git-scm.com https://www.git-scm.com/book");
    expect(tags(markup).filter((tag) => tag === "p")).toHaveLength(2);
  });

  test("its words are only words", () => {
    const markup = card({ title: '<img src=x onerror="a">', description: "<script>x</script>" });
    expect(tags(markup)).not.toContain("img");
    expect(tags(markup)).not.toContain("script");
  });

  test.each([
    ["a script as its address", { url: "javascript:alert(1)" }],
    ["a name in front of the site", { url: "https://bank.com@evil.example/" }],
    ["an email address", { url: "mailto:a@b.example" }],
    ["no address", { url: undefined }],
    ["a kind we don't know", { kind: "podcast" }],
    ["a title with the address of another site", { url: "https://evil.example/", title: "https://github.com" }],
    ["a description with the address of another site", { url: "https://evil.example/", description: "www.github.com" }],
  ])("a stored card with %s is not shown, and has no link", (_, attrs) => {
    const markup = card(attrs);
    expect(text(markup)).toBe(notice);
    expect(tags(markup)).not.toContain("a");
  });

  test("one without attrs doesn't throw, and one inside a list shows", () => {
    for (const attrs of [undefined, null, 5, "x", []]) expect(text(show(doc({ type: "reference", attrs })))).toBe(notice);
    expect(text(show(doc(node("bulletList", node("listItem", { type: "reference", attrs: { url: "https://a.example/", title: "A", description: "", kind: "tool" } })))))).toContain("Tool, a.example");
  });
});

describe("words that show another address", () => {
  const linked = (value: string, href: string) => tags(show(doc(p(words(value, link(href)))))).includes("a");

  test.each([
    ["https://github.com", "https://evil.example/"],
    ["http://github.com/patria", "https://github.com.evil.example/"],
    ["www.bank.co.id", "https://evil.example/"],
    ["github.com", "https://evil.example/"],
    ["github.com/patria.", "https://evil.example/"],
    ["Read https://github.com first", "https://evil.example/"],
    ["https://git\u200bhub.com", "https://evil.example/"],
    ["https://github.com@evil.example", "https://other.example/"],
    ["help@bank.com", "mailto:help@evil.example"],
    ["https://docs.github.com", "https://github.com/"],
  ])("%j leading to %s shows only the words", (value, href) => {
    expect(linked(value, href)).toBe(false);
    expect(text(show(doc(p(words(value, link(href))))))).toBe(value);
  });

  test.each([
    ["https://github.com", "https://github.com/patria"],
    ["github.com", "https://www.github.com/"],
    ["www.github.com", "https://github.com/"],
    ["https://github.com", "https://docs.github.com/"],
    ["GitHub.com", "https://github.com/"],
    ["help@bank.com", "mailto:help@bank.com"],
    ["the Git website", "https://git-scm.com/"],
    ["Node.js", "https://nodejs.org/"],
    ["Read e.g. the guide on GitHub.", "https://evil.example/"],
  ])("%j leading to %s stays a link", (value, href) => {
    expect(linked(value, href)).toBe(true);
  });

  test("a link cut in two by bold is judged whole", () => {
    const markup = show(doc(p(words("https://git", link("https://evil.example/"), { type: "bold" }), words("hub.com", link("https://evil.example/")))));
    expect(tags(markup)).not.toContain("a");
  });
});

describe("what we don't know", () => {
  test("a block says so and shows its text, and the rest shows", () => {
    const markup = show(doc(node("table", words("cell "), words("two", { type: "bold" })), p(words("after"))));
    expect(text(markup)).toBe(`${notice} cell two after`);
    expect(markup).toMatch(/<strong[^>]*>two/);
  });

  test("loose text and paragraphs keep their order, and loose text shares a paragraph", () => {
    const markup = show(doc(node("table", words("one "), words("two"), p(words("three")), words("four"))));
    expect(text(markup)).toBe(`${notice} one two three four`);
    expect(markup).toMatch(/<p[^>]*>one two<\/p>/);
  });

  test("an unknown node inside a line shows its own text", () => {
    expect(text(show(doc(p({ type: "mention", text: "@sam" }))))).toBe(`${notice} @sam`);
  });

  test("a block with text of its own shows it", () => {
    expect(text(show(doc({ type: "formula", text: "held" })))).toBe(`${notice} held`);
  });

  test("a block without text still says so", () => {
    expect(text(show(doc({ type: "image", attrs: { src: "javascript:1" } })))).toBe(notice);
  });

  test.each([
    ["a paragraph", p(node("mention", words("held")))],
    ["a list item", node("bulletList", node("listItem", node("video", words("held"))))],
    ["a list", node("bulletList", node("video", words("held")))],
    ["a callout", node("callout", node("video", words("held")))],
    ["a heading", node("heading", node("video", words("held")))],
    ["a code block", node("codeBlock", node("video", words("held")))],
  ])("also inside %s", (_, block) => {
    const shown = text(show(doc(block)));
    expect(shown).toContain(notice);
    expect(shown).toContain("held");
  });

  test("inside a line it doesn't start a new paragraph", () => {
    expect(tags(show(doc(p(node("mention", words("held")))))).filter((tag) => tag === "p")).toHaveLength(1);
  });

  test("an unknown mark, or one without a type, shows the plain text", () => {
    expect(show(doc(p(words("plain", { type: "blink" }, {}, null))))).toMatch(/<p[^>]*>plain<\/p>/);
  });
});

describe("hostile bodies", () => {
  test.each([null, undefined, {}, "text", 3, [], doc(), { type: "doc", content: "x" }, { type: "paragraph", content: [words("x")] }, doc(p()), doc(p(words("  "))), doc(null, 4, "x"), doc(node("bulletList", node("listItem", p())))])(
    "%j is an empty lesson",
    (body) => {
      expect(text(show(body))).toBe(empty);
    },
  );

  test("wrong types anywhere don't throw", () => {
    const body = doc({ type: "heading", attrs: null }, { type: "orderedList", content: {} }, p({ type: "text", text: 5 }, { type: "text", text: "ok", marks: "bold" }), { content: [null] });
    expect(text(show(body))).toBe(`ok ${notice}`);
  });

  test.each([200, 50_000])("%i levels deep still shows the text at the bottom", (levels) => {
    for (const type of ["bulletList", "paragraph", "mystery"]) {
      let block: unknown = words("bottom");
      for (let i = 0; i < levels; i++) block = node(type, block);
      expect(text(show(doc(block)))).toContain("bottom");
    }
  });

  test("markup in text stays text", () => {
    expect(show(doc(p(words("<script>x</script>"))))).not.toContain("<script>");
  });
});

describe("the parts of a lesson", () => {
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [words(text)] });

  test("each large heading has an id, and the list beside the lesson uses it", () => {
    const body = doc(heading(2, "One"), heading(3, "Small"), heading(2, "  "), heading(2, "Two"));
    expect(lessonParts(body)).toEqual([{ id: "part-1", title: "One" }, { id: "part-2", title: "Two" }]);
    expect([...show(body).matchAll(/<h2 id="([^"]*)"/g)].map((match) => match[1])).toEqual(["part-1", "part-2"]);
  });

  test("a lesson that isn't a lesson has none", () => {
    for (const body of [null, "text", {}, doc()]) expect(lessonParts(body)).toEqual([]);
  });
});

describe("a lesson written right to left", () => {
  const rtl = (...content: unknown[]) => show(doc(...content)).startsWith('<div dir="rtl"');

  test("runs that way as a whole, also with a word of Latin letters in it", () => {
    expect(rtl(p(words("Git هو نظام لحفظ عملك خطوة بخطوة")))).toBe(true);
    expect(rtl(p(words("Git saves your work, step by step.")))).toBe(false);
    expect(rtl(p(words("A word of Arabic: عمل")))).toBe(false);
  });

  test("code doesn't count, because it is always Latin", () => {
    const code = "git commit --message first --author somebody";
    expect(rtl(p(words("احفظ عملك")), node("codeBlock", words(code)), p(words(code, { type: "code" })))).toBe(true);
  });
});
