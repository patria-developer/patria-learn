import { crc32 } from "node:zlib";
import { describe, expect, test } from "vitest";
import { checkFile as inBrowser, zipNames } from "./file-check";
import { fileEndings, isFileKind, kindOfName } from "./file-kinds";
import { limits } from "./limits";
import { checkFile as onServer, zipNames as fromServer } from "./server/files";

/** What the check says. The browser's way and the server's way are both asked, and have to say the same. */
function checked(name: string, bytes: Uint8Array) {
  const [browser, server] = [inBrowser(name, bytes), onServer(name, bytes)];
  expect(browser, `the browser and the server disagree about ${name}`).toEqual(server);
  return server;
}

type Part = { name: string; data?: string | Uint8Array; more?: Uint8Array; note?: string };
const number32 = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};

/**
 * A zip as Word writes one, with nothing squeezed: each part as it is, then the list of the parts, then the record
 * that says where the list starts. `note` is what a zip may say after that record.
 */
function zip(parts: Part[], note = "") {
  const files: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const { name, data = "", more = new Uint8Array(), note: about = "" } of parts) {
    const called = Buffer.from(name);
    const body = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
    // What the part and the list both say about it: the version, that names are UTF-8, the date, the check sum, the sizes.
    const same = Buffer.alloc(26);
    same.writeUInt16LE(20, 0);
    same.writeUInt16LE(0x0800, 2);
    same.writeUInt16LE(0x21, 8);
    same.writeUInt32LE(crc32(body), 10);
    same.writeUInt32LE(body.length, 14);
    same.writeUInt32LE(body.length, 18);
    same.writeUInt16LE(called.length, 22);
    same.writeUInt16LE(more.length, 24);
    // Only in the list: how long the note about the part is, and where the part starts.
    const where = Buffer.alloc(14);
    where.writeUInt16LE(Buffer.byteLength(about), 0);
    where.writeUInt32LE(at, 10);
    const file = Buffer.concat([number32(0x04034b50), same, called, more, body]);
    list.push(Buffer.concat([number32(0x02014b50), Buffer.from([20, 0]), same, where, called, more, Buffer.from(about)]));
    files.push(file);
    at += file.length;
  }
  const listed = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(listed.length, 12);
  end.writeUInt32LE(at, 16);
  end.writeUInt16LE(Buffer.byteLength(note), 20);
  return Buffer.concat([...files, listed, end, Buffer.from(note)]);
}
/** In a zip made here without a note at its end: where the last record starts, and where it says the list starts. */
const record = (bytes: Buffer) => bytes.length - 22;
const listAt = (bytes: Buffer) => bytes.readUInt32LE(record(bytes) + 16);
/** The same bytes with one number in them changed. */
function changed(bytes: Buffer, at: number, value: number, size: 2 | 4 = 2) {
  const copy = Buffer.from(bytes);
  if (size === 2) copy.writeUInt16LE(value, at);
  else copy.writeUInt32LE(value, at);
  return copy;
}

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** The three parts Word needs to open a document. */
const wordParts: Part[] = [
  {
    name: "[Content_Types].xml",
    data: `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  },
  {
    name: "_rels/.rels",
    data: `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  },
  {
    name: "word/document.xml",
    data: `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Selamat datang</w:t></w:r></w:p></w:body></w:document>`,
  },
];
const wordNames = wordParts.map((part) => part.name);
const docx = (...more: Part[]) => zip([...wordParts, ...more]);
const without = (name: string) => zip(wordParts.filter((part) => part.name !== name));
/** Where the list tells about the document itself, its last part: 28 bytes on is how long its name is, then how much more is said, then how long its note is. */
const lastListed = (bytes: Buffer) => listAt(bytes) + 2 * 46 + "[Content_Types].xml_rels/.rels".length;

/** A PDF of one empty page, written by hand, with the table at its end that says where each part starts. */
function pdf() {
  const parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>", "<</Title(Lembar kerja)>>"];
  // The second line is what a PDF writes to say that it isn't text.
  let all = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const starts = parts.map((part, n) => {
    const start = all.length;
    all += `${n + 1} 0 obj\n${part}\nendobj\n`;
    return start;
  });
  const table = all.length;
  all += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}`;
  all += `trailer\n<</Size ${parts.length + 1}/Root 1 0 R/Info 4 0 R>>\nstartxref\n${table}\n%%EOF\n`;
  return Buffer.from(all, "latin1");
}

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const page = Buffer.from("<!doctype html><html><body><script>alert(1)</script></body></html>");
const oldWord = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
const plain = Buffer.from("Selamat pagi, apa kabar?\nمرحبا بالعالم\nこんにちは世界\n🎉 selesai\n");
const bom = Buffer.from([0xef, 0xbb, 0xbf]);
const markdown = Buffer.concat([bom, Buffer.from("# Catatan\n\n- satu\n- dua\n\n[tautan](https://example.org)\n")]);
const table = Buffer.from('nama,jumlah\r\nAna,=1+1\r\nBudi,"=HYPERLINK(""http://example.org"")"\r\n"Citra, S.Kom",+3\r\n');
/** A file of this size, of the letter a after its start. */
function filled(size: number, start: Uint8Array | string = "") {
  const bytes = Buffer.alloc(size, "a");
  bytes.set(typeof start === "string" ? Buffer.from(start, "latin1") : start);
  return bytes;
}

/** The same numbers on every run. */
function dice(seed = 1) {
  return (below: number) => (seed = (seed * 48_271) % 2_147_483_647) % below;
}

describe("what the end of a name says", () => {
  test.each([
    ["notes.pdf", "pdf"],
    ["NOTES.PDF", "pdf"],
    ["Notes.Pdf", "pdf"],
    ["Laporan Akhir.DOCX", "docx"],
    ["read.me.TXT", "txt"],
    ["README.MD", "md"],
    ["Data.Csv", "csv"],
    ["archive.tar.pdf", "pdf"],
    ["setup.exe.pdf", "pdf"],
    ["notes.pdf.docx", "docx"],
    ["宿題.txt", "txt"],
    ["folder/notes.md", "md"],
    ["a.csv", "csv"],
  ])("%j is a %s", (name, kind) => {
    expect(kindOfName(name)).toBe(kind);
  });

  test.each([
    "slides.pptx", "sheet.xlsx", "old.doc", "macros.docm", "template.dotx", "setup.exe", "notes.md.exe", "notes.pdf.exe", "page.html", "page.htm", "drawing.svg", "all.zip", "notes.docx.zip", "script.js",
    "notes", "", ".pdf", ".PDF", ".docx", ".txt", ".md", ".csv", "pdf", "notespdf", "notes.pd", "notes.pdf ", "notes.pdf.", "notes.pdf/", "notes.pdf\0", "notes.pdf;", "notes.txt:hidden", "notes.pdf\n",
  ])("%j is nothing a lesson takes", (name) => {
    expect(kindOfName(name)).toBeUndefined();
  });

  test("a kind is one of the five, and nothing that only looks like a name in the list", () => {
    expect(["pdf", "docx", "txt", "md", "csv"].map(isFileKind)).toEqual([true, true, true, true, true]);
    for (const wrong of ["PDF", "doc", "exe", "", " pdf", "__proto__", "constructor", "toString", "hasOwnProperty", null, undefined, 3, ["pdf"], { pdf: 1 }]) expect(isFileKind(wrong), String(wrong)).toBe(false);
    expect(fileEndings).toBe(".pdf,.docx,.txt,.md,.csv");
  });
});

describe("what is taken", () => {
  test.each<[string, string, () => Uint8Array, string]>([
    ["a PDF", "Lembar kerja.pdf", pdf, "pdf"],
    ["a PDF whose name is in capitals", "NOTES.PDF", pdf, "pdf"],
    ["a Word document", "Tugas 1.docx", docx, "docx"],
    ["a Word document whose name is in capitals", "TUGAS.DOCX", docx, "docx"],
    ["a Word document with a picture and other parts in it", "Tugas.docx", () => docx({ name: "word/media/image1.png", data: png }, { name: "docProps/app.xml", data: xml }), "docx"],
    ["a Word document with a part that only starts like the one for macros", "Tugas.docx", () => docx({ name: "word/vbaProject.bin.txt", data: "x" }), "docx"],
    ["text in four scripts and an emoji", "salam.txt", () => plain, "txt"],
    ["text of one letter", "a.txt", () => Buffer.from("a"), "txt"],
    ["Markdown that starts with the mark some editors put first", "catatan.md", () => markdown, "md"],
    ["Markdown with HTML in it", "page.MD", () => page, "md"],
    ["a table with a sum in it", "nilai.csv", () => table, "csv"],
    ["a table in capitals", "NILAI.CSV", () => table, "csv"],
    ["a PDF named as text, when all of it is text", "odd.txt", () => Buffer.from("%PDF-1.4\n1 0 obj\n"), "txt"],
  ])("%s", (_, name, bytes, kind) => {
    expect(checked(name, bytes())).toEqual({ kind });
  });

  test("the PDF and the Word document made here are what they should be", () => {
    const sheet = pdf().toString("latin1");
    // Every line of the table points at the start of its part.
    const starts = [...sheet.matchAll(/^(\d{10}) 00000 n $/gm)].map((line) => Number(line[1]));
    expect(starts.map((start) => sheet.slice(start, start + 7))).toEqual(["1 0 obj", "2 0 obj", "3 0 obj", "4 0 obj"]);
    expect(sheet.slice(Number(/startxref\n(\d+)/.exec(sheet)![1])).startsWith("xref")).toBe(true);
    expect(zipNames(docx())).toEqual(wordNames);
  });
});

describe("what is refused", () => {
  test.each(["notes.pdf", "notes.docx", "notes.txt", "notes.md", "notes.csv", "setup.exe", "", "notes"])("an empty file named %j", (name) => {
    expect(checked(name, new Uint8Array())).toEqual({ problem: "empty" });
  });

  test.each<[string, () => Uint8Array]>([
    ["slides.pptx", docx],
    ["sheet.xlsx", docx],
    ["old.doc", () => oldWord],
    ["macros.docm", () => docx({ name: "word/vbaProject.bin", data: "x" })],
    ["template.dotx", docx],
    ["setup.exe", () => Buffer.from("MZ\x90\0\x03\0\0\0", "latin1")],
    ["notes.md.exe", () => markdown],
    ["notes.pdf.exe", pdf],
    ["page.html", () => page],
    ["drawing.svg", () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ["photo.png", () => png],
    ["all.zip", docx],
    ["notes", () => plain],
    ["", () => plain],
    [".pdf", pdf],
    [".docx", docx],
    [".txt", () => plain],
    [".md", () => markdown],
    [".csv", () => table],
    ["notes.pdf ", pdf],
    ["notes.pdf.", pdf],
    ["notes.txt\0", () => plain],
  ])("a file named %j, whatever is in it", (name, bytes) => {
    expect(checked(name, bytes())).toEqual({ problem: "not-allowed" });
  });

  test.each<[string, () => Uint8Array]>([
    ["a PNG", () => png],
    ["a web page", () => page],
    ["a Word document", docx],
    ["plain text", () => plain],
    ["a PDF after an empty line", () => Buffer.concat([Buffer.from("\n"), pdf()])],
    ["a PDF after a space", () => Buffer.concat([Buffer.from(" "), pdf()])],
    ["a PDF after the mark some editors put first", () => Buffer.concat([bom, pdf()])],
    ["a web page with a PDF after it", () => Buffer.concat([page, pdf()])],
    ["a PDF after 1000 other bytes", () => Buffer.concat([Buffer.alloc(1000, 0x20), pdf()])],
    ["only the first four letters of one", () => Buffer.from("%PDF")],
    ["the letters without the dash", () => Buffer.from("%PDF1.4\n%%EOF")],
    ["the letters in small", () => Buffer.from("%pdf-1.4\n%%EOF")],
    ["one byte", () => Buffer.from("%")],
  ])("named .pdf: %s", (_, bytes) => {
    expect(checked("notes.pdf", bytes())).toEqual({ problem: "not-pdf" });
    expect(checked("NOTES.PDF", bytes())).toEqual({ problem: "not-pdf" });
  });

  /** A program, and after it a document whose last record says rightly where its list now starts. */
  const glued = () => Buffer.concat([Buffer.from("MZ"), changed(docx(), record(docx()) + 16, listAt(docx()) + 2, 4)]);

  test.each<[string, () => Uint8Array]>([
    ["a zip without the document", () => without("word/document.xml")],
    ["a zip without the list of what its parts are", () => without("[Content_Types].xml")],
    ["a zip with other things in it", () => zip([{ name: "photo.png", data: png }, { name: "notes.txt", data: plain }])],
    ["a zip whose document is only part of a longer name", () => zip([wordParts[0]!, { name: "word/document.xml.bak", data: "x" }, { name: "old/word/document.xml", data: "x" }])],
    ["a zip with nothing in it", () => zip([])],
    ["plain text", () => plain],
    ["a PDF", pdf],
    ["a Word document of before 2007", () => oldWord],
    ["the first two letters of a zip and then text", () => Buffer.from("PK plain text that goes on for a while, longer than the last record of a zip")],
    ["a document cut off in the middle", () => docx().subarray(0, docx().length >> 1)],
    ["a document that misses its last byte", () => docx().subarray(0, docx().length - 1)],
    ["a document that misses its first byte", () => docx().subarray(1)],
    ["a document whose list is said to start after the end of the file", () => changed(docx(), record(docx()) + 16, docx().length + 5, 4)],
    ["a document whose list is said to start in its last bytes", () => changed(docx(), record(docx()) + 16, docx().length - 30, 4)],
    ["a document whose list is said to start where a part starts", () => changed(docx(), record(docx()) + 16, 0, 4)],
    ["a document that says it has more parts than its list holds", () => changed(docx(), record(docx()) + 10, 4)],
    ["a document that says it is too large for this kind of list", () => changed(docx(), record(docx()) + 10, 0xffff)],
    ["a document that says its list is told elsewhere", () => changed(docx(), record(docx()) + 16, 0xffffffff, 4)],
    // The last part in the list is the document itself, so its name is read before anything else shows that the list is wrong.
    ["a document whose list says more about its last part than the file holds", () => changed(docx(), lastListed(docx()) + 30, 60_000)],
    ["a document whose list has a note about its last part that the file doesn't hold", () => changed(docx(), lastListed(docx()) + 32, 60_000)],
    ["a program with a document glued to its end", glued],
  ])("named .docx: %s", (_, bytes) => {
    expect(checked("notes.docx", bytes())).toEqual({ problem: "not-docx" });
  });

  test("the program with a document glued on is a zip that can be read, and is refused all the same", () => {
    expect(zipNames(glued())).toEqual(wordNames);
  });

  test.each(["word/document2.xml", "word/document1.xml", "word/document10.xml"])("a Word document whose text is in %s, as some programs name it, is one", (name) => {
    expect(checked("Tugas.docx", zip([...wordParts.filter((part) => part.name !== "word/document.xml"), { name, data: xml }]))).toEqual({ kind: "docx" });
  });

  test.each(["word/document-2.xml", "word/document2.xml.rels", "word/_rels/document2.xml", "word/documents.xml", "xl/document2.xml", "document2.xml", "WORD/DOCUMENT.XML", "word/document2.xmlx"])(
    "a zip with %s and no document is not a Word document",
    (name) => {
      expect(checked("Tugas.docx", zip([...wordParts.filter((part) => part.name !== "word/document.xml"), { name, data: xml }]))).toEqual({ problem: "not-docx" });
    },
  );

  test.each(["word/vbaProject.bin", "word/VBAPROJECT.BIN", "WORD/VbaProject.Bin", "word/vbaproject.bin", "vbaProject.bin", "customUI/vbaProject.bin", "word\\vbaProject.bin"])(
    "a Word document that holds macros, in %j",
    (name) => {
      expect(checked("notes.docx", docx({ name, data: oldWord }))).toEqual({ problem: "macros" });
      expect(checked("NOTES.DOCX", zip([{ name, data: "x" }, ...wordParts]))).toEqual({ problem: "macros" });
    },
  );

  test("macros without a document are no Word document at all", () => {
    expect(checked("notes.docx", zip([wordParts[0]!, { name: "word/vbaProject.bin", data: "x" }]))).toEqual({ problem: "not-docx" });
  });

  const sixteen = (text: string, order: "le" | "be", mark = true) => {
    const little = Buffer.from(text, "utf16le");
    const bytes = order === "le" ? little : Buffer.from(little).swap16();
    return Buffer.concat([mark ? Buffer.from(order === "le" ? [0xff, 0xfe] : [0xfe, 0xff]) : Buffer.alloc(0), bytes]);
  };
  test.each<[string, () => Uint8Array]>([
    ["UTF-16 as Windows Notepad saves it", () => sixteen("Selamat pagi", "le")],
    ["UTF-16 the other way round", () => sixteen("Selamat pagi", "be")],
    ["UTF-16 without its mark", () => sixteen("Selamat pagi", "le", false)],
    ["Japanese in UTF-16", () => sixteen("こんにちは世界", "le")],
    ["Windows-1252 with an é", () => Buffer.from("caf\xe9 au lait", "latin1")],
    ["Windows-1252 with typographic quotes", () => Buffer.from("\x93quoted\x94", "latin1")],
    ["a PNG", () => png],
    ["a PDF with its line that says it isn't text", pdf],
    ["a Word document", docx],
    ["text with a NUL in the middle", () => Buffer.from("one\0two")],
    ["text with a NUL at the end", () => Buffer.from("one two\0")],
    ["only a NUL", () => Buffer.from([0])],
    ["text of 3 MB with a NUL as its last byte", () => Buffer.concat([Buffer.alloc(3_000_000, "a"), Buffer.from([0])])],
  ])("named as text: %s", (_, bytes) => {
    for (const name of ["notes.txt", "notes.md", "notes.csv", "NOTES.TXT"]) expect(checked(name, bytes()), name).toEqual({ problem: "not-text" });
  });
});

describe("text is UTF-8, and the browser and the server agree on what that is", () => {
  const bytes = (...values: number[]) => Buffer.from(values);
  const around = (middle: Buffer) => Buffer.concat([Buffer.from("before "), middle, Buffer.from(" after")]);

  test.each<[string, Buffer]>([
    ["only the mark some editors put first", bom],
    ["that mark and then words", Buffer.concat([bom, plain])],
    ["that mark in the middle", around(bom)],
    ["a letter of two bytes", bytes(0xc3, 0xa9)],
    ["a letter of three bytes", bytes(0xe2, 0x82, 0xac)],
    ["an emoji of four bytes", bytes(0xf0, 0x9f, 0x98, 0x80)],
    ["the last character before the halves of a pair", bytes(0xed, 0x9f, 0xbf)],
    ["the first character after the halves of a pair", bytes(0xee, 0x80, 0x80)],
    ["the sign that stands for a character that couldn't be read", bytes(0xef, 0xbf, 0xbd)],
    ["the very last character there is", bytes(0xf4, 0x8f, 0xbf, 0xbf)],
    ["the smallest characters of two, three and four bytes", bytes(0xc2, 0x80, 0xe0, 0xa0, 0x80, 0xf0, 0x90, 0x80, 0x80)],
    ["a tab, a line feed and the other signs below a space, but no NUL", Buffer.from(Array.from({ length: 31 }, (_, n) => n + 1))],
  ])("taken: %s", (_, text) => {
    for (const each of [text, around(text)]) expect(checked("notes.txt", each)).toEqual({ kind: "txt" });
  });

  test.each<[string, Buffer]>([
    ["a byte that only continues a letter", bytes(0x80)],
    ["the last byte that only continues a letter", bytes(0xbf)],
    ["the start of a letter of two bytes and nothing after it", bytes(0xc3)],
    ["the start of a letter of two bytes and then a plain letter", bytes(0xc3, 0x41)],
    ["NUL written with two bytes", bytes(0xc0, 0x80)],
    ["a plain letter written with two bytes", bytes(0xc1, 0xbf)],
    ["a slash written with three bytes", bytes(0xe0, 0x80, 0xaf)],
    ["a letter of two bytes written with three", bytes(0xe0, 0x9f, 0xbf)],
    ["a letter of three bytes written with four", bytes(0xf0, 0x8f, 0xbf, 0xbf)],
    ["the first half of a pair", bytes(0xed, 0xa0, 0x80)],
    ["the second half of a pair", bytes(0xed, 0xbf, 0xbf)],
    ["an emoji written as its two halves", bytes(0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80)],
    ["an emoji that misses its last byte", bytes(0xf0, 0x9f, 0x98)],
    ["an emoji that misses its last two bytes", bytes(0xf0, 0x9f)],
    ["an emoji that misses all but its first byte", bytes(0xf0)],
    ["an emoji whose last byte is a plain letter", bytes(0xf0, 0x9f, 0x98, 0x41)],
    ["a character after the very last one", bytes(0xf4, 0x90, 0x80, 0x80)],
    ["a start that no character has", bytes(0xf5, 0x80, 0x80, 0x80)],
    ["a character of five bytes", bytes(0xf8, 0x88, 0x80, 0x80, 0x80)],
    ["a character of six bytes", bytes(0xfc, 0x84, 0x80, 0x80, 0x80, 0x80)],
    ["the byte FE", bytes(0xfe)],
    ["the byte FF", bytes(0xff)],
  ])("refused: %s", (_, text) => {
    // Alone, between words, after a letter and before one: a plain letter after a cut-off character doesn't finish it.
    for (const each of [text, around(text), Buffer.concat([Buffer.from("x"), text]), Buffer.concat([text, Buffer.from("x")])]) {
      expect(checked("notes.txt", each), each.toString("hex")).toEqual({ problem: "not-text" });
    }
  });

  /** A third way to tell: text that is UTF-8 is the same bytes again after it is read and written. */
  const readsBack = (text: Buffer) => Buffer.from(text.toString("utf8"), "utf8").equals(text);
  /** The bytes, as letters and numbers, when the browser, the server and the third way don't all say the same. */
  function disagreed(text: Buffer) {
    const wanted = JSON.stringify(readsBack(text) && !text.includes(0) ? { kind: "md" } : { problem: "not-text" });
    return JSON.stringify(inBrowser("a.md", text)) === wanted && JSON.stringify(onServer("a.md", text)) === wanted ? [] : [text.toString("hex")];
  }

  test("every pair of bytes", () => {
    const wrong: string[] = [];
    for (let first = 0; first < 256; first++) for (let second = 0; second < 256; second++) wrong.push(...disagreed(bytes(first, second)));
    expect(wrong).toEqual([]);
  });

  test("every start of a longer character, with bytes that may and may not follow it", () => {
    const wrong: string[] = [];
    const edges = [0x00, 0x41, 0x7f, 0x80, 0x8f, 0x90, 0x9f, 0xa0, 0xbf, 0xc0, 0xff];
    for (let first = 0xe0; first < 256; first++) {
      for (const second of edges) {
        for (const third of edges) {
          wrong.push(...disagreed(bytes(first, second, third)));
          for (const fourth of edges) wrong.push(...disagreed(bytes(first, second, third, fourth)));
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  test("bytes thrown together, and real text cut anywhere or with one byte changed", () => {
    const random = dice(7);
    // More of the bytes that start and continue a letter than chance would give.
    const likely = [0x41, 0x0a, 0x20, 0x80, 0xa0, 0xbf, 0xc2, 0xc3, 0xe0, 0xe2, 0xed, 0xef, 0xf0, 0xf4, 0x9f, 0x98, 0xbb];
    const tried: Buffer[] = [];
    for (let run = 0; run < 20_000; run++) tried.push(Buffer.from(Array.from({ length: 1 + random(8) }, () => (random(3) ? likely[random(likely.length)]! : random(256)))));
    for (let end = 1; end <= plain.length; end++) tried.push(plain.subarray(0, end));
    for (let start = 1; start < plain.length; start++) tried.push(plain.subarray(start));
    for (let at = 0; at < plain.length; at++) {
      const one = Buffer.from(plain);
      one[at] = random(256);
      tried.push(one);
    }
    expect(tried.flatMap(disagreed)).toEqual([]);
    // Both answers came up often enough to mean something.
    const taken = tried.filter((text) => "kind" in onServer("a.md", text)).length;
    expect(taken).toBeGreaterThan(1000);
    expect(tried.length - taken).toBeGreaterThan(1000);
  });
});

describe("the largest file", () => {
  test("20 MB is taken, as a PDF and as text", () => {
    expect(limits.fileBytes).toBe(20_000_000);
    expect(checked("large.pdf", filled(limits.fileBytes, "%PDF-1.7\n"))).toEqual({ kind: "pdf" });
    expect(checked("large.txt", filled(limits.fileBytes))).toEqual({ kind: "txt" });
  });

  test("a Word document of exactly 20 MB is taken", () => {
    const empty = docx({ name: "word/media/large.bin" }).length;
    const large = docx({ name: "word/media/large.bin", data: Buffer.alloc(limits.fileBytes - empty, 7) });
    expect(large.length).toBe(limits.fileBytes);
    expect(checked("large.docx", large)).toEqual({ kind: "docx" });
  });

  test("one byte more is too big, whatever kind it is", () => {
    const over = filled(limits.fileBytes + 1, "%PDF-1.7\n");
    for (const name of ["large.pdf", "large.docx", "large.txt", "large.md", "large.csv", "LARGE.PDF"]) expect(checked(name, over), name).toEqual({ problem: "too-big" });
    const document = docx({ name: "word/media/large.bin", data: Buffer.alloc(limits.fileBytes, 7) });
    expect(checked("large.docx", document)).toEqual({ problem: "too-big" });
  });
});

describe("the order of the checks", () => {
  test("empty comes before the name", () => {
    expect(checked("setup.exe", new Uint8Array())).toEqual({ problem: "empty" });
  });

  test("the name comes before the size", () => {
    const over = filled(limits.fileBytes + 1);
    for (const name of ["film.mp4", "notes", ".pdf"]) expect(checked(name, over), name).toEqual({ problem: "not-allowed" });
  });

  test("the size comes before what is in the file", () => {
    const over = filled(limits.fileBytes + 1, png);
    over[over.length - 1] = 0;
    for (const name of ["large.pdf", "large.docx", "large.csv"]) expect(checked(name, over), name).toEqual({ problem: "too-big" });
  });
});

describe("the names inside a zip", () => {
  const names = (count: number) => Array.from({ length: count }, (_, n) => `word/media/image${n + 1}.png`);

  test("the server reads them with the same code", () => {
    expect(fromServer).toBe(zipNames);
  });

  test("in the order of its list, whatever letters they have", () => {
    const called = ["[Content_Types].xml", "word/document.xml", "word/média/図 1.png", "مجلد/ملف.xml", "🎉.txt", "", "a".repeat(300)];
    expect(zipNames(zip(called.map((name) => ({ name, data: name }))))).toEqual(called);
  });

  test("a zip with nothing in it has no names", () => {
    expect(zipNames(zip([]))).toEqual([]);
  });

  test.each([1, 2, 300, 65_534, 65_535])("with a note of %i bytes at its end", (length) => {
    expect(zipNames(zip(wordParts, "n".repeat(length)))).toEqual(wordNames);
  });

  test("bytes after the zip that its last record doesn't count make it unreadable, however few or many", () => {
    const real = docx();
    for (const after of [1, 2, 22, 0xffff, 0x10000, 0x10001, 0x10002, 70_000, 3_000_000]) expect(zipNames(Buffer.concat([real, Buffer.alloc(after)])), String(after)).toBeUndefined();
    // And a note that is said to be longer or shorter than it is.
    const noted = zip(wordParts, "note");
    const noteSize = noted.length - 4 - 2;
    expect(zipNames(noted)).toEqual(wordNames);
    for (const said of [0, 3, 5, 400]) expect(zipNames(changed(noted, noteSize, said)), String(said)).toBeUndefined();
  });

  describe("a zip whose last record and list disagree is one that two programs can read differently, so it isn't read", () => {
    const macros = { name: "word/vbaProject.bin", data: "x" };
    const hiding = docx(macros);

    test("as it is, the document with macros is seen for what it is", () => {
      expect(zipNames(hiding)).toEqual([...wordNames, macros.name]);
      expect(checked("Tugas.docx", hiding)).toEqual({ problem: "macros" });
    });

    test.each([
      ["both counts say one part fewer, so the part with the macros is not counted", () => changed(changed(hiding, record(hiding) + 8, 3), record(hiding) + 10, 3)],
      ["only the count of all parts says one fewer", () => changed(hiding, record(hiding) + 10, 3)],
      ["only the count of this disk's parts says one fewer", () => changed(hiding, record(hiding) + 8, 3)],
      ["both counts say one part more", () => changed(changed(hiding, record(hiding) + 8, 5), record(hiding) + 10, 5)],
      ["the list is said to be one byte shorter", () => changed(hiding, record(hiding) + 12, hiding.readUInt32LE(record(hiding) + 12) - 1, 4)],
      ["the list is said to be one byte longer", () => changed(hiding, record(hiding) + 12, hiding.readUInt32LE(record(hiding) + 12) + 1, 4)],
      ["the list is said to be only its last part, the one with the macros", () => changed(hiding, record(hiding) + 12, 46 + macros.name.length, 4)],
      ["the list is said to start at its second part", () => changed(changed(hiding, record(hiding) + 16, listAt(hiding) + 46 + "[Content_Types].xml".length, 4), record(hiding) + 8, 3)],
    ])("%s", (_, bytes) => {
      expect(zipNames(bytes())).toBeUndefined();
      expect(checked("Tugas.docx", bytes())).toEqual({ problem: "not-docx" });
    });

    // Two lists one after the other: a harmless one that the record points to, then the real one, with the macros.
    const twoLists = (count: number, size: (harmless: number, real: number) => number) => {
      const harmless = docx();
      const first = harmless.subarray(listAt(harmless), record(harmless));
      const second = hiding.subarray(listAt(hiding), record(hiding));
      const end = Buffer.from(hiding.subarray(record(hiding)));
      end.writeUInt16LE(count, 8);
      end.writeUInt16LE(count, 10);
      end.writeUInt32LE(size(first.length, second.length), 12);
      return Buffer.concat([hiding.subarray(0, listAt(hiding)), first, second, end]);
    };

    test.each([
      ["the record counts and measures only the harmless one", () => twoLists(3, (harmless) => harmless)],
      ["the record counts the harmless one and measures both", () => twoLists(3, (harmless, real) => harmless + real)],
      ["the record counts the harmless one and measures the real one", () => twoLists(3, (_, real) => real)],
    ])("two lists, and %s", (_, bytes) => {
      expect(zipNames(bytes())).toBeUndefined();
      expect(checked("Tugas.docx", bytes())).toEqual({ problem: "not-docx" });
    });

    test("two lists that the record counts and measures as one are one list, and the macros in it are seen", () => {
      expect(zipNames(twoLists(7, (harmless, real) => harmless + real))).toEqual([...wordNames, ...wordNames, macros.name]);
      expect(checked("Tugas.docx", twoLists(7, (harmless, real) => harmless + real))).toEqual({ problem: "macros" });
    });
  });

  test.each([1, 2, 17, 2000])("%i parts", (count) => {
    expect(zipNames(zip(names(count).map((name) => ({ name, data: "x" }))))).toEqual(names(count));
  });

  test("65,534 parts are read, and 65,535 is how a larger zip says that its list is told elsewhere", () => {
    const most = zipNames(zip(names(65_534).map((name) => ({ name }))));
    expect(most).toHaveLength(65_534);
    expect(most!.at(-1)).toBe("word/media/image65534.png");
    expect(zipNames(zip(names(65_535).map((name) => ({ name }))))).toBeUndefined();
  });

  test("what else the list says about a part is stepped over", () => {
    // The time a part was changed, as zip tools on Linux and macOS write it.
    const time = Buffer.from([0x55, 0x54, 5, 0, 1, 0, 0, 0, 0]);
    const parts: Part[] = [
      { name: "[Content_Types].xml", data: "a", more: time },
      { name: "word/document.xml", data: "b", note: "the text" },
      { name: "word/styles.xml", data: "c", more: Buffer.alloc(700, 1), note: "n".repeat(900) },
      { name: "word/settings.xml", data: "d" },
    ];
    expect(zipNames(zip(parts, "made by hand"))).toEqual(parts.map((part) => part.name));
  });

  test("a zip that is a piece of a longer run of bytes is read from its own start", () => {
    const real = docx();
    const longer = Buffer.concat([Buffer.alloc(1000, 0x50), real, Buffer.alloc(500, 0x4b)]);
    expect(zipNames(longer.subarray(1000, 1000 + real.length))).toEqual(wordNames);
    expect(zipNames(new Uint8Array(longer.buffer, longer.byteOffset + 1000, real.length))).toEqual(wordNames);
    expect(checked("notes.docx", longer.subarray(1000, 1000 + real.length))).toEqual({ kind: "docx" });
  });

  test.each<[string, () => Uint8Array]>([
    ["nothing", () => new Uint8Array()],
    ["one byte", () => Buffer.from("P")],
    ["21 bytes", () => zip([]).subarray(0, 21)],
    ["22 empty bytes", () => new Uint8Array(22)],
    ["text", () => plain],
    ["a PNG", () => png],
    ["a PDF", pdf],
    ["the start of a zip and nothing after it", () => Buffer.from("PK\x03\x04", "latin1")],
    ["the mark of a last record with too little after it", () => Buffer.concat([number32(0x06054b50), Buffer.alloc(10)])],
    ["a list that is said to start after the end", () => changed(docx(), record(docx()) + 16, docx().length, 4)],
    ["a list that is said to start in the last record", () => changed(docx(), record(docx()) + 16, record(docx()) + 1, 4)],
    ["a list that is said to start 46 bytes before the end", () => changed(docx(), record(docx()) + 16, docx().length - 46, 4)],
    ["a list that is said to start where the first part starts", () => changed(docx(), record(docx()) + 16, 0, 4)],
    ["a list that is said to start one byte late", () => changed(docx(), record(docx()) + 16, listAt(docx()) + 1, 4)],
    ["a list that is said to start at the largest number there is", () => changed(docx(), record(docx()) + 16, 0xffffffff, 4)],
    ["a list that is said to start just below the largest number", () => changed(docx(), record(docx()) + 16, 0xfffffffe, 4)],
    ["more parts than the list holds", () => changed(docx(), record(docx()) + 10, 4)],
    ["65,535 parts in a small zip", () => changed(docx(), record(docx()) + 10, 0xffff)],
    ["a first name that is said to be longer than the file", () => changed(docx(), listAt(docx()) + 28, 60_000)],
    ["a first part with more said about it than the file holds", () => changed(docx(), listAt(docx()) + 30, 60_000)],
    ["a first part with a note that is said to be longer than the file", () => changed(docx(), listAt(docx()) + 32, 60_000)],
  ])("%s isn't a zip that can be read", (_, bytes) => {
    expect(zipNames(bytes())).toBeUndefined();
  });

  test("a name that is said to go on after the end of the file isn't read, also when it is the last one", () => {
    // One part in the list, whose name is said to be 1000 letters. The file ends long before that.
    const one = zip([{ name: "word/document.xml" }]);
    expect(zipNames(one)).toEqual(["word/document.xml"]);
    expect(zipNames(changed(one, listAt(one) + 28, 1000))).toBeUndefined();
    // The same for what comes after the name. The list ends where the last record starts: a part that is said to go on
    // into that record, to the end of the file or past it, isn't read.
    const after = one.length - (listAt(one) + 46 + "word/document.xml".length);
    for (const said of [1, 21, after, after + 1]) {
      expect(zipNames(changed(one, listAt(one) + 30, said)), String(said)).toBeUndefined();
      expect(zipNames(changed(one, listAt(one) + 32, said)), String(said)).toBeUndefined();
    }
  });

  test("whatever the bytes are, it answers with names or with nothing, and so does the check", () => {
    const random = dice();
    const real = docx({ name: "word/media/image1.png", data: png, more: Buffer.from([0x55, 0x54, 5, 0, 1, 0, 0, 0, 0]), note: "a picture" });
    const tried: Uint8Array[] = [];
    // A real zip cut off anywhere, at its end and at its start.
    for (let length = 0; length <= real.length; length++) tried.push(real.subarray(0, length));
    for (let start = 1; start < real.length; start += 3) tried.push(real.subarray(start));
    // A real zip with one byte changed, everywhere.
    for (let at = 0; at < real.length; at++) {
      for (const value of [0, 0xff, random(256)]) {
        const one = Buffer.from(real);
        one[at] = value;
        tried.push(one);
      }
    }
    // Noise, and noise with the marks of a zip thrown in: a last record, and parts of a list where it points.
    for (let run = 0; run < 400; run++) {
      const noise = Buffer.from(Array.from({ length: random(600) }, () => random(256)));
      tried.push(noise);
      if (noise.length < 100) continue;
      const marked = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), noise]);
      const end = marked.length - 22 - random(40);
      marked.writeUInt32LE(0x06054b50, end);
      marked.writeUInt16LE(random(2) ? random(9) : random(65_536), end + 10);
      const points = random(4) ? random(marked.length) : random(0xffffffff);
      marked.writeUInt32LE(points, end + 16);
      for (let at = points; at + 46 < end && random(5); at += 46 + random(60)) {
        marked.writeUInt32LE(0x02014b50, at);
        for (const field of [28, 30, 32]) marked.writeUInt16LE(random(3) ? random(30) : random(65_536), at + field);
      }
      tried.push(marked);
    }
    const said = { names: 0, nothing: 0 };
    for (const bytes of tried) {
      const found = zipNames(bytes);
      if (found === undefined) said.nothing++;
      else {
        said.names++;
        expect(found.every((name) => typeof name === "string")).toBe(true);
      }
      const answer = checked("a.docx", bytes);
      expect([undefined, "empty", "not-docx", "macros"]).toContain("problem" in answer ? answer.problem : undefined);
    }
    // Both answers came up often enough to mean something.
    expect(said.names).toBeGreaterThan(100);
    expect(said.nothing).toBeGreaterThan(1000);
  });
});
