import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { limits } from "./limits";
import { uploadFile } from "./upload-file";

/** What the browser sends a file with, as far as the upload uses it. `answer` says what the site does with a request. */
class Sending {
  static all: Sending[] = [];
  static answer: (request: Sending) => void = () => {};
  method = "";
  address = "";
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  responseText = "";
  stopped = false;
  upload: { onprogress?: (event: { loaded: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  ontimeout?: () => void;
  constructor() {
    Sending.all.push(this);
  }
  open(method: string, address: string) {
    [this.method, this.address] = [method, address];
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
    queueMicrotask(() => Sending.answer(this));
  }
  abort() {
    this.stopped = true;
    this.onabort?.();
  }
}
/** The requests that left the browser. */
const sent = () => Sending.all.filter((request) => request.body !== undefined);
const answers = (status: number, body: string) => {
  Sending.answer = (request) => {
    [request.status, request.responseText] = [status, body];
    request.onload?.();
  };
};
beforeEach(() => {
  Sending.all = [];
  Sending.answer = () => {};
  vi.stubGlobal("XMLHttpRequest", Sending);
});
afterEach(() => vi.unstubAllGlobals());

const file = (content: BlobPart = "%PDF-1.4\n%%EOF\n", name = "Lembar kerja.pdf") => new File([content], name);
const problem = async (from: ReturnType<typeof uploadFile>) => ((await from) as { problem: string }).problem;
const stored = (kind = "pdf") => JSON.stringify({ id: "abc", kind, bytes: 15, extra: 1 });

test("a stored file comes back with its id, kind and size", async () => {
  answers(200, stored());
  const sheet = file();
  expect(await uploadFile(sheet)).toEqual({ id: "abc", kind: "pdf", bytes: 15 });
  expect(sent()).toHaveLength(1);
  expect(sent()[0]).toMatchObject({ method: "POST", address: "/api/files?name=Lembar%20kerja.pdf", headers: { "Content-Type": "application/octet-stream" } });
  expect(sent()[0]!.body).toBe(sheet);
});

test.each([
  ["notes.pdf", "pdf", "%PDF-1.7"],
  ["NOTES.PDF", "pdf", "%PDF-1.7"],
  ["salam.txt", "txt", "Selamat pagi, مرحبا, こんにちは 🎉"],
  ["catatan.md", "md", "\ufeff# Catatan"],
  ["nilai.csv", "csv", "nama,jumlah\r\nAna,=1+1\r\n"],
])("%s is sent as a %s", async (name, kind, content) => {
  answers(200, stored(kind));
  expect(await uploadFile(file(content, name))).toEqual({ id: "abc", kind, bytes: 15 });
});

test.each(["a&b=c.txt", "50% #1?.txt", "a+b.txt", "宿題 🎉.txt", "../../x.txt", "a\r\nb.txt"])("the name %j goes in the address, and reads back the same there", async (name) => {
  answers(200, stored("txt"));
  await uploadFile(file("words", name));
  const address = new URL(sent()[0]!.address, "http://site.test");
  expect(address.pathname).toBe("/api/files");
  expect(address.searchParams.get("name")).toBe(name);
  expect([...address.searchParams.keys()]).toEqual(["name"]);
});

test("what the server or nginx refuses is said in words", async () => {
  const cases: [number, string, RegExp][] = [
    [401, '{"problem":"signed-out"}', /signed out\. Sign in again in a new tab/],
    [403, '{"problem":"not-mentor"}', /aren't a mentor any more/],
    [400, '{"problem":"empty"}', /This file is empty/],
    [413, '{"problem":"too-big"}', /too large: the most is 20 MB/],
    [415, '{"problem":"not-allowed"}', /can't be added\. Choose a PDF, a Word document \(\.docx\), or a \.txt, \.md or \.csv file/],
    [415, '{"problem":"not-pdf"}', /ends in \.pdf, but it isn't a PDF/],
    [415, '{"problem":"not-docx"}', /ends in \.docx, but it isn't a Word document/],
    [415, '{"problem":"macros"}', /holds macros.*without macros/],
    [415, '{"problem":"not-text"}', /can't be read as text\. Save it as UTF-8/],
    [409, '{"problem":"no-space"}', /100 MB of pictures and files.*24 hours/],
    [500, '{"problem":"failed"}', /couldn't be added\. Wait a moment/],
    [403, '{"problem":"failed"}', /Wait a moment/],
    [413, "<html>413 Request Entity Too Large</html>", /too large: the most is 20 MB/],
    [413, "", /too large/],
    [503, "The site isn't answering right now.", /Wait a moment/],
    [502, "<html>502 Bad Gateway</html>", /Wait a moment/],
    [200, "<html>", /Wait a moment/],
    [200, "", /Wait a moment/],
    [200, "null", /Wait a moment/],
    [200, "7", /Wait a moment/],
    [200, '"abc"', /Wait a moment/],
    [200, "[]", /Wait a moment/],
    [200, "{}", /Wait a moment/],
    [500, '{"problem":"__proto__"}', /Wait a moment/],
    [500, '{"problem":"toString"}', /Wait a moment/],
    [500, '{"problem":["empty"]}', /Wait a moment/],
    [500, '{"problem":"something new"}', /Wait a moment/],
  ];
  for (const [status, body, words] of cases) {
    answers(status, body);
    const result = await uploadFile(file());
    expect(result, body).toEqual({ problem: expect.stringMatching(words) });
  }
  expect(sent()).toHaveLength(cases.length);
});

test("an answer that isn't about the file that was checked is not taken", async () => {
  const wrong = [
    [200, stored("docx")],
    [200, stored("txt")],
    [200, stored("PDF")],
    [200, JSON.stringify({ id: "abc", bytes: 15 })],
    [200, JSON.stringify({ id: 7, kind: "pdf", bytes: 15 })],
    [200, JSON.stringify({ kind: "pdf", bytes: 15 })],
    [200, JSON.stringify({ id: "abc", kind: "pdf", bytes: "15" })],
    [200, JSON.stringify({ id: "abc", kind: "pdf" })],
    [200, JSON.stringify([{ id: "abc", kind: "pdf", bytes: 15 }])],
    // A good answer under a status that says it went wrong, or that it went elsewhere.
    [500, stored()],
    [404, stored()],
    [302, stored()],
    [199, stored()],
    [0, stored()],
  ] as const;
  for (const [status, body] of wrong) {
    answers(status, body);
    expect(await problem(uploadFile(file())), `${status} ${body}`).toMatch(/couldn't be added\. Wait a moment/);
  }
  answers(201, stored());
  expect(await uploadFile(file())).toEqual({ id: "abc", kind: "pdf", bytes: 15 });
});

test("a file that a lesson doesn't take is refused before anything is sent", async () => {
  answers(200, stored());
  const cases: [BlobPart, string, RegExp][] = [
    ["", "notes.pdf", /This file is empty/],
    ["", "setup.exe", /This file is empty/],
    ["MZ", "setup.exe", /can't be added\. Choose a PDF/],
    ["words", "notes", /can't be added/],
    ["words", "slides.pptx", /Slides and spreadsheets can be exported as a PDF/],
    ["words", "notes.md.exe", /can't be added/],
    ["words", ".txt", /can't be added/],
    ["<!doctype html><script>alert(1)</script>", "page.pdf", /ends in \.pdf, but it isn't a PDF/],
    ["\n%PDF-1.4", "late.pdf", /isn't a PDF/],
    ["plain words", "notes.docx", /ends in \.docx, but it isn't a Word document/],
    ["PK\x03\x04 and then nothing a zip has", "notes.docx", /isn't a Word document/],
    [new Uint8Array([0x63, 0x61, 0x66, 0xe9]), "notes.txt", /can't be read as text/],
    [new Uint8Array([0xff, 0xfe, 0x68, 0, 0x69, 0]), "notes.md", /can't be read as text/],
    ["one\0two", "notes.csv", /can't be read as text/],
    [new Uint8Array([0xed, 0xa0, 0x80]), "notes.txt", /can't be read as text/],
  ];
  for (const [content, name, words] of cases) expect(await problem(uploadFile(file(content, name))), name).toMatch(words);
  expect(Sending.all).toEqual([]);
});

test("a file over the limit is never read, and never sent", async () => {
  answers(200, stored());
  const read = vi.fn(async () => new ArrayBuffer(1));
  const huge = (size: number, name = "film.pdf") => ({ name, size, arrayBuffer: read, slice: read, stream: read, text: read }) as unknown as File;
  expect(await problem(uploadFile(huge(limits.fileBytes + 300_000)))).toMatch(/This file is 20\.3 MB, and the most is 20 MB\. Make it smaller, or split it in two/);
  expect(await problem(uploadFile(huge(limits.fileBytes + 1)))).toMatch(/This file is 20 MB, and the most is 20 MB/);
  expect(await problem(uploadFile(huge(3_400_000_000, "scan.DOCX")))).toMatch(/This file is 3400 MB, and the most is 20 MB/);
  // What a lesson doesn't take anyway is told so, not to make it smaller.
  for (const name of ["film.mp4", "slides.pptx", "notes", ".pdf"]) expect(await problem(uploadFile(huge(3_400_000_000, name))), name).toMatch(/This kind of file can't be added/);
  expect(read).not.toHaveBeenCalled();
  expect(Sending.all).toEqual([]);
});

test("exactly the limit is read and sent", async () => {
  answers(200, JSON.stringify({ id: "abc", kind: "txt", bytes: limits.fileBytes }));
  expect(await uploadFile(file(new Uint8Array(limits.fileBytes).fill(0x61), "large.txt"))).toEqual({ id: "abc", kind: "txt", bytes: limits.fileBytes });
  expect(sent()).toHaveLength(1);
});

test("how much has left is told as it goes", async () => {
  Sending.answer = (request) => {
    for (const loaded of [0, 4000, 9000, 15]) request.upload.onprogress?.({ loaded });
    [request.status, request.responseText] = [200, stored()];
    request.onload?.();
  };
  const told: number[] = [];
  expect(await uploadFile(file(), { onProgress: (left) => told.push(left) })).toMatchObject({ id: "abc" });
  expect(told).toEqual([0, 4000, 9000, 15]);
  // Nobody listening is fine too.
  expect(await uploadFile(file())).toMatchObject({ id: "abc" });
});

test("stopped by the page before it left: nothing is sent", async () => {
  answers(200, stored());
  expect(await uploadFile(file(), { signal: AbortSignal.abort() })).toEqual({ problem: "Adding the file was stopped." });
  expect(sent()).toEqual([]);
});

test("stopped by the page on the way: the request is stopped too, and a late answer changes nothing", async () => {
  const page = new AbortController();
  Sending.answer = () => page.abort();
  expect(await uploadFile(file(), { signal: page.signal })).toEqual({ problem: "Adding the file was stopped." });
  expect(sent()).toHaveLength(1);
  expect(sent()[0]!.stopped).toBe(true);
});

test("no connection, a connection that drops, and one that takes too long", async () => {
  for (const how of ["onerror", "ontimeout", "onabort"] as const) {
    Sending.answer = (request) => request[how]?.();
    expect(await uploadFile(file()), how).toEqual({ problem: "The file didn't reach the site. Check your internet connection, then try again." });
  }
  // The same when the page could have stopped it and didn't.
  Sending.answer = (request) => request.onerror?.();
  expect(await problem(uploadFile(file(), { signal: new AbortController().signal }))).toMatch(/internet connection/);
});

test("a browser that can't read the file says that, not that the connection failed, and sends nothing", async () => {
  const unreadable = { name: "notes.pdf", size: 10, arrayBuffer: () => Promise.reject(new Error("NotReadableError")) } as unknown as File;
  expect(await problem(uploadFile(unreadable))).toBe("Your browser couldn't read this file. Check that it is still where it was, then add it again.");
  expect(Sending.all).toEqual([]);
});

test("a folder dropped on the text is refused for what it is, without being read", async () => {
  const read = vi.fn(() => Promise.reject(new Error("NotReadableError")));
  for (const size of [4096, 1]) {
    expect(await problem(uploadFile({ name: "Handouts", size, arrayBuffer: read } as unknown as File))).toMatch(/^This kind of file can't be added\./);
  }
  expect(await problem(uploadFile({ name: "Handouts", size: 0, arrayBuffer: read } as unknown as File))).toBe("This file is empty. Choose another one.");
  expect(read).not.toHaveBeenCalled();
  expect(Sending.all).toEqual([]);
});
