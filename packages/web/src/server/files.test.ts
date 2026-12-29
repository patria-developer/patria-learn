import { crc32 } from "node:zlib";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { FileKind } from "../file-kinds";
import { limits } from "../limits";
import { askedInside, useTestDatabase } from "./db/for-tests";
import { chapters, courses, images, lessons, members, topics } from "./db/schema";
import { addFile, asDownload, checkFile, downloadName, readFile } from "./files";
import { addImage, cleanImages, readImage } from "./images";
import type { Member } from "./permissions";
import { startTestStorage } from "./storage-for-tests";
import { publish, saveLesson, unpublish } from "./writing";

const store = vi.hoisted(() => ({ settings: {} as Record<string, string> }));
vi.mock("./settings", () => ({ settings: () => store.settings }));

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let storage: Awaited<ReturnType<typeof startTestStorage>>;
beforeAll(async () => {
  storage = await startTestStorage();
  Object.assign(store.settings, storage.settings);
  db = await useTestDatabase();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
}, 30_000);
afterAll(() => storage.stop());
beforeEach(async () => {
  storage.reset();
  await db.execute(sql`truncate topics, courses, chapters, lessons, members, images restart identity cascade`);
  await db.insert(topics).values({ name: "Design", position: 10 });
  await db.insert(members).values([ana, budi].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })));
});

const person = (id: string, name: string, isAdmin = false): Member => ({ id, name, image: null, role: "mentor", isAdmin });
const ana = person("ana", "Ana");
const budi = person("budi", "Budi");
const sari = person("sari", "Sari", true);

/** A zip with nothing squeezed: each part as it is, then the list of the parts, then the record that says where the list starts. */
function zip(parts: [name: string, data: string | Uint8Array][]) {
  const files: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, data] of parts) {
    const body = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
    const file = Buffer.alloc(30);
    file.writeUInt32LE(0x04034b50, 0);
    file.writeUInt16LE(20, 4);
    file.writeUInt32LE(crc32(body), 14);
    file.writeUInt32LE(body.length, 18);
    file.writeUInt32LE(body.length, 22);
    file.writeUInt16LE(Buffer.byteLength(name), 26);
    const listed = Buffer.alloc(46);
    listed.writeUInt32LE(0x02014b50, 0);
    file.copy(listed, 6, 4);
    listed.writeUInt32LE(at, 42);
    files.push(file, Buffer.from(name), body);
    list.push(listed, Buffer.from(name));
    at += file.length + Buffer.byteLength(name) + body.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(Buffer.concat(list).length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...files, ...list, end]);
}
/** Every value a byte can have, so a copy that changes any of them shows. */
const everyByte = Buffer.from(Array.from({ length: 256 }, (_, value) => value));
const docx = (...more: [string, string | Uint8Array][]) => zip([["[Content_Types].xml", "<Types/>"], ["word/document.xml", "<w:document/>"], ["word/media/image1.bin", everyByte], ...more]);
const pdf = () => Buffer.concat([Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<</Type/Catalog>>\nendobj\n", "latin1"), everyByte, Buffer.from("\n%%EOF\n")]);
const text = () => Buffer.from("Selamat pagi\r\nمرحبا بالعالم\nこんにちは世界\n🎉 selesai\n");
const markdown = () => Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("# Catatan\n\n- satu\n- dua\n")]);
const table = () => Buffer.from("nama,jumlah\r\nAna,=1+1\r\n");
const small = () => sharp({ create: { width: 30, height: 20, channels: 3, background: "red" } }).jpeg().toBuffer();

async function added(name: string, bytes: Buffer<ArrayBuffer>, member = ana) {
  const result = await addFile(member, name, bytes);
  if ("problem" in result) throw new Error(result.problem);
  return result;
}
const rows = () => db.select().from(images);
const rowIds = async () => (await rows()).map((row) => row.id).sort();
const kept = () => [...storage.files.keys()].sort();

/** A picture or a file that is already there, without the work of making one. */
async function there(id: string, { member = ana, bytes = 100, age = 0, unused = undefined as number | undefined, kind = "pdf" as string | null } = {}) {
  const size = kind === null ? 1 : 0;
  await db.insert(images).values({ id, memberId: member.id, width: size, height: size, bytes, kind, createdAt: new Date(Date.now() - age), lastUsedAt: new Date(Date.now() - (unused ?? age)) });
  storage.files.set(id, Buffer.from(id));
  return id;
}
const id = (letter: string) => letter.repeat(32);
const hour = 3_600_000;
const day = 24 * hour;

/** A course of this member with one lesson that shows these pictures and files. */
async function course(member: Member, shows: string[], status: "draft" | "published" | "unpublished" = "published") {
  const [made] = await db.insert(courses).values({ title: "C", description: "About it", level: "Beginner", topicId: 1, authorName: member.name, authorId: member.id, status, publishedAt: new Date() }).returning();
  const [chapter] = await db.insert(chapters).values({ courseId: made!.id, title: "One", position: 0 }).returning();
  await db.insert(lessons).values({ chapterId: chapter!.id, title: "L", position: 0, body: { type: "doc" }, images: shows });
  return made!.id;
}

describe("the server's check", () => {
  test("is the one the browser runs, with the server's way to tell UTF-8", () => {
    expect(checkFile("a.pdf", pdf())).toEqual({ kind: "pdf" });
    expect(checkFile("a.docx", docx())).toEqual({ kind: "docx" });
    expect(checkFile("a.docx", docx(["word/vbaProject.bin", "x"]))).toEqual({ problem: "macros" });
    expect(checkFile("a.txt", text())).toEqual({ kind: "txt" });
    expect(checkFile("a.txt", Buffer.from("caf\xe9", "latin1"))).toEqual({ problem: "not-text" });
    expect(checkFile("a.txt", Buffer.from([0xed, 0xa0, 0x80]))).toEqual({ problem: "not-text" });
    expect(checkFile("a.exe", text())).toEqual({ problem: "not-allowed" });
  });
});

describe("what a download is called", () => {
  test.each<[string | null | undefined, FileKind, string]>([
    ["Lembar kerja", "pdf", "Lembar kerja.pdf"],
    ["Lembar kerja.pdf", "pdf", "Lembar kerja.pdf"],
    ["Lembar kerja.PDF", "pdf", "Lembar kerja.pdf"],
    ["Lembar kerja.Pdf  ", "pdf", "Lembar kerja.pdf"],
    ["Lembar kerja .pdf", "pdf", "Lembar kerja.pdf"],
    ["TUGAS.DOCX", "docx", "TUGAS.docx"],
    ["catatan.txt", "txt", "catatan.txt"],
    ["BACA.MD", "md", "BACA.md"],
    ["nilai.Csv", "csv", "nilai.csv"],
    ["v1.2 final", "pdf", "v1.2 final.pdf"],
    // The ending is that of what the file is, whatever the name says it is.
    ["notes.pdf", "docx", "notes.pdf.docx"],
    ["notes.docx", "pdf", "notes.docx.pdf"],
    ["setup.exe", "pdf", "setup.exe.pdf"],
    ["page.html", "txt", "page.html.txt"],
    ["run.bat", "csv", "run.bat.csv"],
    ["notes.md", "txt", "notes.md.txt"],
    ['a\\b/c:d*e?f"g<h>i|j', "txt", "a b c d e f g h i j.txt"],
    ["../../etc/passwd", "txt", "etc passwd.txt"],
    ["..\\..\\boot.ini", "md", "boot.ini.md"],
    ["C:\\Users\\ana\\notes.pdf", "pdf", "C Users ana notes.pdf"],
    ["/absolute/notes", "pdf", "absolute notes.pdf"],
    ["line one\r\nline two\ttabbed", "md", "line one line two tabbed.md"],
    ["bell\u0007 and escape\u001b[0m and delete\u007f", "txt", "bell and escape [0m and delete.txt"],
    ["nul\0inside", "pdf", "nulinside.pdf"],
    ["other\u2028lines\u2029and\u0085more", "pdf", "other lines and more.pdf"],
    [".hidden", "txt", "hidden.txt"],
    ["...dots", "pdf", "dots.pdf"],
    ["  spaces  ", "pdf", "spaces.pdf"],
    [" . . mixed . . ", "csv", "mixed.csv"],
    ["ends with dots...", "pdf", "ends with dots.pdf"],
    ["many    spaces\u00a0\u3000here", "pdf", "many spaces here.pdf"],
    ["", "pdf", "file.pdf"],
    [null, "docx", "file.docx"],
    [undefined, "txt", "file.txt"],
    ["   ", "md", "file.md"],
    ["...", "csv", "file.csv"],
    ["\u200b\u200b", "pdf", "file.pdf"],
    ["///", "pdf", "file.pdf"],
    ['<>:"|?*', "docx", "file.docx"],
    ["\r\n", "pdf", "file.pdf"],
    ["التقرير النهائي", "pdf", "التقرير النهائي.pdf"],
    ["宿題 第1回.docx", "docx", "宿題 第1回.docx"],
    ["Tugas 🎉", "csv", "Tugas 🎉.csv"],
    ["Café à la crème", "txt", "Café à la crème.txt"],
    ["half\ud83d an emoji", "pdf", "half an emoji.pdf"],
  ])("%j as a %s is %j", (asked, kind, name) => {
    expect(downloadName(asked, kind)).toBe(name);
  });

  test("a very long name is cut, and the ending still follows", () => {
    expect(downloadName("a".repeat(300), "pdf")).toBe(`${"a".repeat(100)}.pdf`);
    expect(downloadName("a".repeat(100), "docx")).toBe(`${"a".repeat(100)}.docx`);
    expect(downloadName("宿".repeat(5000), "md")).toBe(`${"宿".repeat(100)}.md`);
    // The cut falls right after a space, and right after a dot.
    expect(downloadName(`${"a".repeat(99)} bcd`, "pdf")).toBe(`${"a".repeat(99)}.pdf`);
    expect(downloadName(`${"a".repeat(99)}.bcd`, "pdf")).toBe(`${"a".repeat(99)}.pdf`);
    expect(downloadName(`${"/".repeat(500)}x`, "txt")).toBe("x.txt");
  });

  // Half an emoji is not text: a header with it can't be written, and the download would fail.
  test.each([98, 99, 100, 101])("a name with an emoji after %i letters is cut between letters, never inside the emoji", (letters) => {
    const name = downloadName(`${"a".repeat(letters)}😀 more`, "pdf");
    expect(name).not.toMatch(/\p{Cs}/u);
    expect([...name.slice(0, -4)].length).toBeLessThanOrEqual(100);
    expect(() => new Headers({ "Content-Disposition": asDownload(name) })).not.toThrow();
  });

  // A family is four people joined by signs that don't show, and a flag is two letters: cut inside, they are other signs.
  test.each([
    ["a family", "👨‍👩‍👧‍👦"],
    ["a flag", "🇮🇩"],
    // One that has no single sign of its own: "é" would be made one letter before it gets here.
    ["a letter with its accent written after it", "q\u0303"],
    ["a hand with a skin colour", "👋🏽"],
  ])("%s on the cut is kept whole or left out", (_, sign) => {
    for (const letters of [98, 99, 100]) {
      const name = downloadName(`${"a".repeat(letters)}${sign}${sign} more`, "pdf").slice(0, -4);
      const kept = name.slice(letters);
      expect([`${sign}${sign}`.slice(0, kept.length), kept.length % sign.length], `${letters} letters, then ${JSON.stringify(kept)}`).toEqual([kept, 0]);
      expect(kept.length / sign.length).toBe(Math.min(2, 100 - letters));
    }
  });

  test("half a letter that reaches the header anyway is written as a sign that can be", () => {
    const header = asDownload("a\ud83d.pdf");
    expect(header).toBe(`attachment; filename="a_.pdf"; filename*=UTF-8''a_.pdf`);
    expect(() => new Headers({ "Content-Disposition": header })).not.toThrow();
  });

  test.each([
    [".pdf", "pdf", "file.pdf"],
    ["  .PDF ", "pdf", "file.pdf"],
    ["notes.md.md", "md", "notes.md.md"],
    // A long name that carries its ending keeps a whole ending, once.
    [`${"n".repeat(99)}.pdf`, "pdf", `${"n".repeat(99)}.pdf`],
    [`${"n".repeat(120)}.pdf`, "pdf", `${"n".repeat(100)}.pdf`],
    // The signs that turn the direction of text would let "fdp.exe" read as "exe.pdf".
    ["invoice\u202efdp.exe", "pdf", "invoice fdp.exe.pdf"],
    ["a\u2066b\u2069c\u202ad\u202ce", "txt", "a b c d e.txt"],
  ] as const)("%j asked for a %s is called %j", (asked, kind, name) => {
    expect(downloadName(asked, kind)).toBe(name);
  });

  /** What a header says a download is called: the plain name for old browsers, and the exact one. */
  const said = (header: string) => {
    const parts = /^attachment; filename="([\x20\x21\x23-\x7e]*)"; filename\*=UTF-8''((?:[A-Za-z0-9!~._-]|%[0-9A-F]{2})*)$/.exec(header);
    return parts && { plain: parts[1]!, exact: decodeURIComponent(parts[2]!) };
  };

  test.each([
    ["notes.pdf", `attachment; filename="notes.pdf"; filename*=UTF-8''notes.pdf`],
    ["Lembar kerja 1.pdf", `attachment; filename="Lembar kerja 1.pdf"; filename*=UTF-8''Lembar%20kerja%201.pdf`],
    ["宿題.docx", `attachment; filename="__.docx"; filename*=UTF-8''%E5%AE%BF%E9%A1%8C.docx`],
    ["Café.txt", `attachment; filename="Caf_.txt"; filename*=UTF-8''Caf%C3%A9.txt`],
    ["🎉.csv", `attachment; filename="__.csv"; filename*=UTF-8''%F0%9F%8E%89.csv`],
    ['a"b\\c%d.pdf', `attachment; filename="a_b_c_d.pdf"; filename*=UTF-8''a%22b%5Cc%25d.pdf`],
    ["it's (1) *new*.md", `attachment; filename="it's (1) *new*.md"; filename*=UTF-8''it%27s%20%281%29%20%2Anew%2A.md`],
    ["a;b,c=d.txt", `attachment; filename="a;b,c=d.txt"; filename*=UTF-8''a%3Bb%2Cc%3Dd.txt`],
    ["%22.pdf", `attachment; filename="_22.pdf"; filename*=UTF-8''%2522.pdf`],
  ])("the header for %j", (name, header) => {
    expect(asDownload(name)).toBe(header);
    expect(said(header)?.exact).toBe(name);
    expect(new Headers({ "Content-Disposition": asDownload(name) }).get("content-disposition")).toBe(header);
  });

  test.each([
    'x"\r\nSet-Cookie: stolen=1',
    'x.pdf"; filename="setup.exe',
    "x\r\n\r\n<script>alert(1)</script>",
    "x\nContent-Type: text/html",
    'x\\"; filename*=UTF-8\'\'setup.exe',
    "x%0d%0aSet-Cookie: a=b",
    "x\0y",
    "x\u2028y\u0085z",
    "\u202egnp.exe",
    "'; DROP TABLE images; --",
  ])("%j can't get out of the header, as a name or as what was asked", (hostile) => {
    for (const name of [hostile, downloadName(hostile, "pdf")]) {
      const header = asDownload(name);
      expect(header).not.toMatch(/[^\x20-\x7e]/);
      expect(header.match(/"/g)).toHaveLength(2);
      expect(said(header)).toEqual({ plain: expect.not.stringMatching(/["\\%]/), exact: name });
      expect(new Headers({ "Content-Disposition": header }).get("content-disposition")).toBe(header);
    }
    expect(downloadName(hostile, "pdf")).not.toMatch(/[\\/:*?"<>|\p{Cc}]/u);
  });

  test("whatever is asked, the name is one a device can hold and the header is one a browser can read", () => {
    const wrong: string[] = [];
    const kinds: FileKind[] = ["pdf", "docx", "txt", "md", "csv"];
    for (let code = 0; code < 0x20000; code++) {
      const sign = String.fromCodePoint(code);
      const kind = kinds[code % kinds.length]!;
      for (const asked of [`x${sign}7`, `${sign}x`, `x${sign}`]) {
        const name = downloadName(asked, kind);
        const header = asDownload(name);
        const fits =
          !/[\\/:*?"<>|\p{Cc}\p{Cs}]/u.test(name) &&
          !/^[.\s]|\s\s/.test(name) &&
          name.endsWith(`.${kind}`) &&
          name.length > kind.length + 1 &&
          !/[.\s]$/.test(name.slice(0, -kind.length - 1)) &&
          said(header)?.exact === name &&
          !/["\\%]/.test(said(header)!.plain);
        if (!fits) wrong.push(`${code.toString(16)}: ${JSON.stringify(asked)} gave ${JSON.stringify(name)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  test("a header of every such name is taken by the server that sends it", () => {
    // Each kind of sign once: plain, a letter with a mark, right to left, a sign of three bytes, an emoji, and the hostile ones.
    for (const sign of ["a", "é", "ش", "題", "🎉", '"', "\\", "%", "\r", "\n", "\0", "\u007f", "\u0080", "\u00ff", "\u0100", "\ud83d", "\udc00", "\ufeff", "\uffff"]) {
      for (const asked of [sign, `x${sign}y`, sign.repeat(150)]) {
        const header = asDownload(downloadName(asked, "pdf"));
        expect(new Headers({ "Content-Disposition": header }).get("content-disposition"), JSON.stringify(asked)).toBe(header);
      }
    }
  });
});

describe("what is stored", () => {
  test.each<[string, string, () => Buffer<ArrayBuffer>, FileKind]>([
    ["a PDF", "Lembar kerja.pdf", pdf, "pdf"],
    ["a Word document", "Tugas 1.DOCX", docx, "docx"],
    ["text", "salam.txt", text, "txt"],
    ["Markdown", "catatan.md", markdown, "md"],
    ["a table", "nilai.csv", table, "csv"],
  ])("%s is kept byte for byte, under an id nobody can guess", async (_, name, make, kind) => {
    const bytes = make();
    const result = await addFile(ana, name, bytes);
    expect(result).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), kind, bytes: bytes.length });
    const stored = storage.files.get((result as { id: string }).id)!;
    expect(stored.equals(make())).toBe(true);
    expect(await rows()).toMatchObject([{ id: (result as { id: string }).id, memberId: "ana", kind, bytes: bytes.length, width: 0, height: 0 }]);
    expect(storage.asked).toEqual([`PUT ${(result as { id: string }).id}`]);
  });

  test("two files, also the same one twice, get ids of their own", async () => {
    const [first, second, third] = [await added("a.pdf", pdf()), await added("a.pdf", pdf()), await added("b.txt", text(), budi)];
    expect(new Set([first.id, second.id, third.id]).size).toBe(3);
    expect((await rows()).map((row) => row.memberId).sort()).toEqual(["ana", "ana", "budi"]);
    expect(kept()).toEqual([first.id, second.id, third.id].sort());
  });

  test.each<[string, string, () => Buffer<ArrayBuffer>, string]>([
    ["an empty file", "notes.pdf", () => Buffer.alloc(0), "empty"],
    ["slides", "slides.pptx", docx, "not-allowed"],
    ["a program", "setup.exe", () => Buffer.from("MZ"), "not-allowed"],
    ["a name without an ending", "notes", text, "not-allowed"],
    ["a web page named .pdf", "page.pdf", () => Buffer.from("<!doctype html><script>alert(1)</script>"), "not-pdf"],
    ["text named .docx", "notes.docx", text, "not-docx"],
    ["a Word document with macros", "notes.docx", () => docx(["word/vbaProject.bin", "x"]), "macros"],
    ["a PDF named .txt", "notes.txt", pdf, "not-text"],
    ["text with a NUL", "notes.csv", () => Buffer.from("a,b\0c"), "not-text"],
    ["a file of one byte over 20 MB", "large.txt", () => Buffer.alloc(limits.fileBytes + 1, "a"), "too-big"],
  ])("%s is refused, and neither a row nor a stored file is left, nor was the storage asked", async (_, name, make, problem) => {
    expect(await addFile(ana, name, make())).toEqual({ problem });
    expect(await rows()).toEqual([]);
    expect(kept()).toEqual([]);
    expect(storage.asked).toEqual([]);
  });

  test("a file of exactly 20 MB is stored", async () => {
    const large = Buffer.alloc(limits.fileBytes, "a");
    large.write("%PDF-1.7\n");
    const result = await added("large.pdf", large);
    expect(result.bytes).toBe(20_000_000);
    expect(storage.files.get(result.id)!.equals(large)).toBe(true);
  });
});

describe("storing", () => {
  test("the file is there before the row", async () => {
    let rowsAtPut = -1;
    storage.when.on = async (method) => {
      if (method === "PUT") rowsAtPut = (await rows()).length;
    };
    await added("a.pdf", pdf());
    expect(rowsAtPut).toBe(0);
    expect(await rows()).toHaveLength(1);
  });

  test("a storage that fails leaves no row", async () => {
    storage.when.fail = "PUT";
    await expect(addFile(ana, "a.pdf", pdf())).rejects.toThrow("answered 500");
    expect(await rows()).toEqual([]);
    expect(kept()).toEqual([]);
  });

  test("a row that fails takes its file with it", async () => {
    await expect(addFile(person("nobody", "No Row"), "a.pdf", pdf())).rejects.toThrow();
    expect(storage.asked.map((one) => one.split(" ")[0])).toEqual(["PUT", "DELETE"]);
    expect(storage.asked[0]!.split(" ")[1]).toBe(storage.asked[1]!.split(" ")[1]);
    expect(kept()).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  test("a database that stops in the middle leaves no file behind, and what was there stays", async () => {
    await there(id("a"));
    const real = db.$client.transaction;
    db.$client.transaction = (() => Promise.reject(new Error("the database is gone"))) as typeof real;
    try {
      await expect(addFile(ana, "a.docx", docx())).rejects.toThrow("the database is gone");
    } finally {
      db.$client.transaction = real;
    }
    expect(kept()).toEqual([id("a")]);
    expect(await rowIds()).toEqual([id("a")]);
  });
});

describe("a member's 100 MB, for pictures and files together", () => {
  const full = (rest = 10) => limits.imageBytesPerMember - rest;

  test("no room left: refused, and nothing stays behind", async () => {
    await there(id("a"), { bytes: full() });
    expect(await addFile(ana, "a.pdf", pdf())).toEqual({ problem: "no-space" });
    expect(await rowIds()).toEqual([id("a")]);
    expect(kept()).toEqual([id("a")]);
  });

  test("a file that fills the room to the last byte fits, and one byte more doesn't", async () => {
    const bytes = text();
    await there(id("a"), { bytes: limits.imageBytesPerMember - bytes.length - 1 });
    expect(await addFile(ana, "a.txt", Buffer.concat([bytes, Buffer.from("ab")]))).toEqual({ problem: "no-space" });
    expect(await addFile(ana, "a.txt", Buffer.concat([bytes, Buffer.from("a")]))).toMatchObject({ kind: "txt" });
    expect((await rows()).reduce((sum, row) => sum + row.bytes, 0)).toBe(limits.imageBytesPerMember);
    expect(await addFile(ana, "a.txt", Buffer.from("a"))).toEqual({ problem: "no-space" });
  });

  test("pictures take from the room a file needs", async () => {
    await there(id("a"), { kind: null, bytes: full() });
    expect(await addFile(ana, "a.pdf", pdf())).toEqual({ problem: "no-space" });
    expect(await rowIds()).toEqual([id("a")]);
  });

  test("files take from the room a picture needs", async () => {
    await there(id("a"), { kind: "docx", bytes: full() });
    expect(await addImage(ana, await small())).toEqual({ problem: "no-space" });
    expect(await rowIds()).toEqual([id("a")]);
    expect(kept()).toEqual([id("a")]);
  });

  test("a picture and a file that each fit alone are counted together", async () => {
    await there(id("a"), { kind: null, bytes: full() / 2 });
    await there(id("b"), { kind: "csv", bytes: full() / 2 });
    expect(await addFile(ana, "a.txt", Buffer.alloc(11, "a"))).toEqual({ problem: "no-space" });
    expect(await addFile(ana, "a.txt", Buffer.alloc(10, "a"))).toMatchObject({ bytes: 10 });
  });

  test("another member's pictures and files don't count", async () => {
    await there(id("a"), { member: budi, bytes: full(), age: 48 * hour });
    await there(id("b"), { member: budi, kind: null, bytes: full(), age: 48 * hour });
    await added("a.pdf", pdf());
    expect(await rows()).toHaveLength(3);
    expect(kept()).toContain(id("a"));
    expect(kept()).toContain(id("b"));
  });

  test("older pictures and files that no lesson uses make room, the ones in use don't", async () => {
    await there(id("a"), { bytes: full(2000) / 2, age: 25 * hour });
    await there(id("b"), { kind: null, bytes: full(2000) / 2, age: 25 * hour });
    await there(id("c"), { bytes: 990, age: 25 * hour });
    await there(id("d"), { kind: null, bytes: 990, age: 25 * hour });
    await course(ana, [id("c"), id("d")], "draft");
    const result = await added("a.docx", docx());
    expect(kept()).toEqual([id("c"), id("d"), result.id].sort());
    expect(await rowIds()).toEqual([id("c"), id("d"), result.id].sort());
  });

  test("a file added a minute ago and not saved yet is still there after the next upload", async () => {
    await there(id("a"), { bytes: full(), age: 60_000 });
    await there(id("b"), { bytes: 10, age: 23 * hour });
    expect(await addFile(ana, "a.pdf", pdf())).toEqual({ problem: "no-space" });
    expect(kept()).toEqual([id("a"), id("b")]);
    expect(await rowIds()).toEqual([id("a"), id("b")]);
  });

  test("making room never touches another member's files, used or not", async () => {
    await there(id("a"), { bytes: full(), age: 25 * hour });
    await there(id("b"), { member: budi, age: 25 * hour });
    await there(id("c"), { member: budi, age: 25 * hour });
    await course(budi, [id("b")]);
    const result = await added("a.pdf", pdf());
    expect(kept()).toEqual([id("b"), id("c"), result.id].sort());
    expect(await rowIds()).toEqual([id("b"), id("c"), result.id].sort());
  });

  test("the old unused ones are removed also when the new file still doesn't fit", async () => {
    await there(id("a"), { bytes: full(), age: 25 * hour });
    await there(id("b"), { bytes: 5, age: 25 * hour });
    await course(ana, [id("a")]);
    await there(id("c"), { bytes: 5 });
    expect(await addFile(ana, "a.pdf", pdf())).toEqual({ problem: "no-space" });
    expect(kept()).toEqual([id("a"), id("c")]);
    expect(await rowIds()).toEqual([id("a"), id("c")]);
  });

  // The database in this test has one connection, so uploads can't overlap here: see the same test for pictures.
  test("the member's row is locked before the room is counted", async () => {
    const asked = await askedInside(db, () => added("a.pdf", pdf()));
    expect(asked[0]).toMatch(/from "members".*for update/);
    expect(asked[1]).toMatch(/sum\("bytes"\).*from "images"/);
    expect(asked.findIndex((one) => /^insert into "images"/.test(one))).toBeGreaterThan(1);
  });

  test("two files at the same moment with room for one: one is stored, and nothing is left of the other", async () => {
    const bytes = pdf();
    await there(id("c"), { bytes: limits.imageBytesPerMember - bytes.length });
    const results = await Promise.all([addFile(ana, "a.pdf", bytes), addFile(ana, "b.pdf", bytes)]);
    expect(results.filter((result) => "id" in result)).toHaveLength(1);
    expect(results.filter((result) => "problem" in result)).toEqual([{ problem: "no-space" }]);
    expect(await rowIds()).toHaveLength(2);
    expect(kept()).toEqual(await rowIds());
  });
});

describe("who may download a file", () => {
  const seenBy = async (file = id("a")) => Promise.all([undefined, ana, budi, sari].map(async (member) => Boolean(await readFile(file, member))));
  const onlyItsMember = [false, true, false, false];
  const everyone = [true, true, true, true];
  const nobody = [false, false, false, false];
  beforeEach(() => there(id("a")));

  test("one that no lesson shows: only its member", async () => expect(await seenBy()).toEqual(onlyItsMember));

  for (const status of ["draft", "unpublished"] as const) {
    test(`in a course that is ${status}: only its member`, async () => {
      await course(ana, [id("a")], status);
      expect(await seenBy()).toEqual(onlyItsMember);
    });
  }

  test("in a published course: everyone, until it is unpublished or taken off", async () => {
    const made = await course(ana, [id("a")]);
    expect(await seenBy()).toEqual(everyone);
    await db.update(courses).set({ status: "unpublished", takenOffAt: new Date() }).where(eq(courses.id, made));
    expect(await seenBy()).toEqual(onlyItsMember);
  });

  test("pasted into someone else's published course: still only its member", async () => {
    await course(budi, [id("a")]);
    expect(await seenBy()).toEqual(onlyItsMember);
  });

  test("another file's lesson, an unknown id and an id that isn't one give nothing", async () => {
    await course(ana, [id("b")]);
    expect(await seenBy()).toEqual(onlyItsMember);
    const wrong = [id("b"), "", "..", `${id("a")}/../x`, id("A"), `${id("a")}' or 1=1 --`, id("a").slice(1), `${id("a")}a`, `${id("a")}\n`, `${"a".repeat(31)}\0`, `${id("a")}?name=x`, "a".repeat(100_000)];
    for (const asked of wrong) expect(await readFile(asked, ana), JSON.stringify(asked.slice(0, 50))).toBeUndefined();
    for (const asked of [undefined, null, 7, [id("a")], { toString: () => id("a") }]) expect(await readFile(asked as never, ana)).toBeUndefined();
  });

  test("what is given says what the file is, and fetches its bytes", async () => {
    const bytes = docx();
    const { id: file } = await added("Tugas.docx", bytes);
    const got = (await readFile(file, ana))!;
    expect(got).toMatchObject({ id: file, kind: "docx", bytes: bytes.length });
    expect(Buffer.from(await (await got.file("GET")).arrayBuffer()).equals(bytes)).toBe(true);
    expect((await got.file("HEAD")).status).toBe(200);
  });

  test("a picture is never given as a file, to anyone, published or not", async () => {
    await there(id("b"), { kind: null });
    expect(await seenBy(id("b"))).toEqual(nobody);
    await course(ana, [id("b")]);
    expect(await seenBy(id("b"))).toEqual(nobody);
    expect(await Promise.all([undefined, ana, budi, sari].map(async (member) => Boolean(await readImage(id("b"), member))))).toEqual(everyone);
  });

  test("a file is never given as a picture, to anyone, published or not", async () => {
    const asPicture = async () => Promise.all([undefined, ana, budi, sari].map(async (member) => Boolean(await readImage(id("a"), member))));
    expect(await asPicture()).toEqual(nobody);
    await course(ana, [id("a")]);
    expect(await asPicture()).toEqual(nobody);
    expect(await seenBy()).toEqual(everyone);
  });

  test.each(["zip", "exe", "PDF", "pdf ", "", "html", "__proto__", "toString"])("a row that says it is %j, a kind this version doesn't know, is given to nobody", async (kind) => {
    await there(id("b"), { kind });
    await course(ana, [id("b")]);
    expect(await seenBy(id("b"))).toEqual(nobody);
    expect(await Promise.all([undefined, ana].map(async (member) => Boolean(await readImage(id("b"), member))))).toEqual([false, false]);
  });

  test.each(["pdf", "docx", "txt", "md", "csv"])("a %s in a published course is given as what it is", async (kind) => {
    await there(id("b"), { kind });
    await course(ana, [id("b")]);
    expect((await readFile(id("b"), undefined))?.kind).toBe(kind);
  });
});

describe("a file in a lesson", () => {
  const doc = (...content: unknown[]) => ({ type: "doc", content });
  const block = (file: { id: string; kind: string; bytes: number }, name = "Lembar kerja") => ({ type: "file", attrs: { ...file, name } });
  const firstLesson = async () => (await db.select().from(lessons).orderBy(lessons.id))[0]!;
  const seenBy = async (file: string) => Promise.all([undefined, ana, budi].map(async (member) => Boolean(await readFile(file, member))));

  test("saving the lesson says which file it shows, and publishing the course gives it to everyone", async () => {
    const file = await added("Lembar kerja.pdf", pdf());
    const made = await course(ana, [], "draft");
    const lesson = await firstLesson();
    expect(await saveLesson(ana, made, lesson.id, { title: "L", body: doc(block(file)), revision: 0, save: "file-save-1", by: "hand" })).toMatchObject({ ok: true });
    expect(await firstLesson()).toMatchObject({ images: [file.id], empty: false });
    expect(await seenBy(file.id)).toEqual([false, true, false]);
    expect(await publish(ana, made)).toMatchObject({ ok: true });
    expect(await seenBy(file.id)).toEqual([true, true, true]);
    await unpublish(ana, made);
    expect(await seenBy(file.id)).toEqual([false, true, false]);
  });

  test("a lesson that shows only a file can be published, and taking the file out makes it its member's alone again", async () => {
    const file = await added("nilai.csv", table());
    const made = await course(ana, [], "draft");
    const lesson = await firstLesson();
    await saveLesson(ana, made, lesson.id, { title: "L", body: doc(block(file)), revision: 0, save: "file-save-2", by: "hand" });
    expect(await publish(ana, made)).toMatchObject({ ok: true });
    const words = doc({ type: "paragraph", content: [{ type: "text", text: "No file any more" }] });
    expect(await saveLesson(ana, made, lesson.id, { title: "L", body: words, revision: 1, save: "file-save-3", by: "hand" })).toMatchObject({ ok: true });
    expect(await firstLesson()).toMatchObject({ images: [] });
    expect(await seenBy(file.id)).toEqual([false, true, false]);
  });

  test("another member's file in a lesson is not given to readers", async () => {
    const file = await added("rahasia.pdf", pdf(), budi);
    const made = await course(ana, [], "draft");
    const lesson = await firstLesson();
    await saveLesson(ana, made, lesson.id, { title: "L", body: doc(block(file)), revision: 0, save: "file-save-4", by: "hand" });
    await publish(ana, made);
    expect(await seenBy(file.id)).toEqual([false, false, true]);
  });
});

describe("cleaning up", () => {
  test("removes the files no lesson of their member uses and that are old enough, and keeps the ones a lesson shows", async () => {
    await there(id("a"), { age: 8 * day, bytes: 11 });
    await there(id("b"), { age: 8 * day, bytes: 22, kind: "docx" });
    await there(id("c"), { age: 8 * day });
    await there(id("d"), { age: 6 * day });
    await there(id("e"), { age: 8 * day, member: budi });
    await there(id("f"), { age: 8 * day, kind: null, bytes: 44 });
    await course(ana, [id("c")], "draft");
    // Someone else's lesson doesn't keep it.
    await course(budi, [id("a"), id("e")]);
    expect(await cleanImages({ unusedSince: new Date(Date.now() - 7 * day) })).toEqual({ removed: 3, bytes: 77, filesLeft: 0 });
    expect(kept()).toEqual([id("c"), id("d"), id("e")]);
    expect(await rowIds()).toEqual([id("c"), id("d"), id("e")]);
  });

  test("a file a published lesson shows stays, however old, and readers still get it", async () => {
    await there(id("a"), { age: 400 * day });
    await course(ana, [id("a")]);
    expect(await cleanImages({ unusedSince: new Date() })).toEqual({ removed: 0, bytes: 0, filesLeft: 0 });
    expect(await readFile(id("a"), undefined)).toMatchObject({ kind: "pdf" });
  });

  test("an old file that was taken out of a lesson yesterday stays, to be put into another", async () => {
    await there(id("a"), { age: 30 * day, unused: day });
    await there(id("b"), { age: 30 * day, unused: 8 * day });
    await cleanImages({ unusedSince: new Date(Date.now() - 7 * day) });
    expect(await rowIds()).toEqual([id("a")]);
    expect(kept()).toEqual([id("a")]);
  });

  test("a file of a kind this version doesn't know is cleaned up like any other", async () => {
    await there(id("a"), { age: 8 * day, kind: "zip" });
    expect(await cleanImages({ unusedSince: new Date(Date.now() - 7 * day) })).toMatchObject({ removed: 1 });
    expect(kept()).toEqual([]);
  });
});
