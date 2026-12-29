import { afterEach, expect, test, vi } from "vitest";
import { limits } from "./limits";
import { uploadImage } from "./upload-image";

afterEach(() => vi.unstubAllGlobals());
const answers = (status: number, body: string) => {
  const sent = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", sent);
  return sent;
};
const file = (content: BlobPart = "bytes", name = "a.jpg", type = "image/jpeg") => new File([content], name, { type });
const problem = async (from: ReturnType<typeof uploadImage>) => ((await from) as { problem: string }).problem;

test("a stored picture comes back with its id and size", async () => {
  const sent = answers(200, JSON.stringify({ id: "abc", width: 2, height: 3, extra: 1 }));
  const picture = file();
  expect(await uploadImage(picture)).toEqual({ id: "abc", width: 2, height: 3 });
  expect(sent).toHaveBeenCalledWith("/api/images", expect.objectContaining({ method: "POST", body: picture }));
});

test("what the server or nginx refuses is said in words", async () => {
  const cases: [number, string, RegExp][] = [
    [401, '{"problem":"signed-out"}', /signed out\. Sign in again in a new tab/],
    [403, '{"problem":"not-mentor"}', /aren't a mentor any more/],
    [413, '{"problem":"too-big"}', /too large.*10 MB.*40 megapixels.*1000/],
    [415, '{"problem":"not-a-picture"}', /JPEG, PNG, WebP or GIF/],
    [409, '{"problem":"no-space"}', /100 MB.*24 hours/],
    [500, '{"problem":"failed"}', /Wait a moment/],
    [413, "<html>413 Request Entity Too Large</html>", /too large/],
    [503, "The site isn't answering right now.", /Wait a moment/],
    [200, "<html>", /Wait a moment/],
    [500, '{"problem":"__proto__"}', /Wait a moment/],
  ];
  for (const [status, body, words] of cases) {
    answers(status, body);
    expect(await problem(uploadImage(file())), body).toMatch(words);
  }
});

test("a file that is too large, empty or a HEIC photo isn't sent", async () => {
  const sent = answers(200, "{}");
  expect(await problem(uploadImage(file(new Uint8Array(limits.imageBytes + 300_000))))).toMatch(/This file is 10\.3 MB, and the most is 10 MB/);
  expect(await problem(uploadImage(file("")))).toMatch(/empty/);
  expect(await problem(uploadImage(file("x", "IMG_1.HEIC", "")))).toMatch(/HEIC photo/);
  expect(await problem(uploadImage(file("x", "photo", "image/heif")))).toMatch(/HEIC photo/);
  expect(await problem(uploadImage(file("\0\0\0\x18ftypheic\0\0\0\0", "renamed.jpg")))).toMatch(/HEIC photo/);
  expect(sent).not.toHaveBeenCalled();
});

test("no connection, or stopped by the page", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  expect(await problem(uploadImage(file()))).toMatch(/internet connection/);
  expect(await problem(uploadImage(file(), AbortSignal.abort()))).toMatch(/stopped/);
});
