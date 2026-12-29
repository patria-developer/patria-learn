import { crc32 } from "node:zlib";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { limits } from "../limits";
import { askedInside, useTestDatabase } from "./db/for-tests";
import { chapters, courses, images, lessons, members, topics } from "./db/schema";
import { addImage, cleanImages, mostFrames, readImage } from "./images";
import type { Member } from "./permissions";
import { startTestStorage } from "./storage-for-tests";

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

const flat = (width: number, height: number, background = "red") => sharp({ create: { width, height, channels: 3, background } });
/** Frames of one colour each, taking turns, so no two neighbours are the same and get merged. */
const animation = (width: number, height: number, frames: number) => {
  const size = width * height * 3;
  const raw = Buffer.alloc(size * frames);
  for (let frame = 0; frame < frames; frame++) raw.fill(frame % 2 ? 0x10 : 0xd0, frame * size, (frame + 1) * size);
  return sharp(raw, { limitInputPixels: false, raw: { width, height: height * frames, channels: 3, pageHeight: height } });
};
const small = () => flat(30, 20).jpeg().toBuffer();

async function added(bytes: Uint8Array, member = ana) {
  const result = await addImage(member, bytes);
  if ("problem" in result) throw new Error(result.problem);
  return result;
}
const rows = () => db.select().from(images);
const rowIds = async () => (await rows()).map((row) => row.id).sort();
const kept = () => [...storage.files.keys()].sort();
async function refused(bytes: Uint8Array, problem: string) {
  expect(await addImage(ana, bytes)).toEqual({ problem });
  expect(await rows()).toEqual([]);
  expect(kept()).toEqual([]);
}

/** A picture that is already there, without the work of making one. */
async function there(id: string, { member = ana, bytes = 100, age = 0, unused = undefined as number | undefined } = {}) {
  await db.insert(images).values({ id, memberId: member.id, width: 1, height: 1, bytes, createdAt: new Date(Date.now() - age), lastUsedAt: new Date(Date.now() - (unused ?? age)) });
  storage.files.set(id, Buffer.from(id));
  return id;
}
const id = (letter: string) => letter.repeat(32);
const hour = 3_600_000;
const day = 24 * hour;

/** A course of this member with one lesson that shows these pictures. */
async function course(member: Member, shows: string[], status: "draft" | "published" | "unpublished" = "published") {
  const [made] = await db.insert(courses).values({ title: "C", level: "Beginner", topicId: 1, authorName: member.name, authorId: member.id, status, publishedAt: new Date() }).returning();
  const [chapter] = await db.insert(chapters).values({ courseId: made!.id, title: "One", position: 0 }).returning();
  await db.insert(lessons).values({ chapterId: chapter!.id, title: "L", position: 0, body: { type: "doc" }, images: shows });
  return made!.id;
}

describe("what is stored", () => {
  for (const kind of ["jpeg", "png", "webp", "gif"] as const) {
    test(`a ${kind} becomes a WebP under an id nobody can guess`, async () => {
      const result = await added(await flat(40, 30).toFormat(kind).toBuffer());
      expect(result).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), width: 40, height: 30 });
      const file = storage.files.get(result.id)!;
      expect((await sharp(file).metadata()).format).toBe("webp");
      expect(await rows()).toMatchObject([{ id: result.id, memberId: "ana", width: 40, height: 30, bytes: file.length }]);
    });
  }

  test("a wide picture is made 1600 wide, a small one isn't made larger, a very tall one still fits a WebP", async () => {
    expect(await added(await flat(3200, 1000).png().toBuffer())).toMatchObject({ width: 1600, height: 500 });
    expect(await added(await flat(300, 200).png().toBuffer())).toMatchObject({ width: 300, height: 200 });
    expect(await added(await flat(100, 20_000).png().toBuffer())).toMatchObject({ width: 82, height: 16_383 });
  });

  test("a photo taken sideways is turned the way the camera held it", async () => {
    // Left half red, right half blue, and a note that says "turn me a quarter to the right".
    const blue = await flat(20, 20, "blue").png().toBuffer();
    const sideways = await flat(40, 20, "red").composite([{ input: blue, left: 20, top: 0 }]).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const result = await added(sideways);
    expect(result).toMatchObject({ width: 20, height: 40 });
    const { data, info } = await sharp(storage.files.get(result.id)!).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    expect(pixel(10, 5)[0]).toBeGreaterThan(200);
    expect(pixel(10, 35)[2]).toBeGreaterThan(200);
  });

  test("the place, the camera and every other note stay behind", async () => {
    const photo = await flat(40, 30)
      .jpeg()
      .withExif({ IFD0: { Make: "SecretCamera", Copyright: "Ana" }, IFD3: { GPSLatitudeRef: "S", GPSLatitude: "6/1 12/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "106/1 48/1 0/1" } })
      .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><SecretPlace/></x:xmpmeta>')
      .withIccProfile("p3")
      .toBuffer();
    expect(photo.includes("SecretCamera") && photo.includes("SecretPlace")).toBe(true);
    const file = storage.files.get((await added(photo)).id)!;
    const said = await sharp(file).metadata();
    expect([said.exif, said.xmp, said.icc, said.iptc, said.orientation]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(file.includes("Secret")).toBe(false);
  });

  for (const kind of ["gif", "webp"] as const) {
    test(`an animated ${kind} keeps moving, at its own speed`, async () => {
      const moving = await animation(12, 8, 4).toFormat(kind, { delay: [100, 200, 300, 400], loop: 0 }).toBuffer();
      const result = await added(moving);
      expect(result).toMatchObject({ width: 12, height: 8 });
      const said = await sharp(storage.files.get(result.id)!, { pages: -1 }).metadata();
      expect([said.format, said.pages, said.pageHeight, said.delay, said.loop]).toEqual(["webp", 4, 8, [100, 200, 300, 400], 0]);
    });
  }

  test("an animation is made smaller frame by frame, also when all frames together are taller than a WebP can be", async () => {
    expect(await added(await animation(2000, 400, 3).gif().toBuffer())).toMatchObject({ width: 1600, height: 320 });
    const long = await added(await animation(20, 200, 100).gif().toBuffer());
    expect(long).toMatchObject({ width: 20, height: 200 });
    expect((await sharp(storage.files.get(long.id)!, { pages: -1 }).metadata()).pages).toBe(100);
  }, 30_000);
});

describe("what is refused", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>';
  const noise = () => sharp(Buffer.from(Array.from({ length: 200 * 100 * 3 }, (_, at) => (at * 7919 + (at >> 3) * 31) % 256)), { raw: { width: 200, height: 100, channels: 3 } });
  const cut = (bytes: Buffer) => bytes.subarray(0, bytes.length >> 1);
  const others: [string, () => Promise<Uint8Array> | Uint8Array][] = [
    ["an SVG", () => Buffer.from(svg)],
    ["an SVG that starts as XML", () => Buffer.from(`<?xml version="1.0"?>${svg}`)],
    ["a web page named .jpg", () => Buffer.from("<!doctype html><script>alert(1)</script>")],
    ["a PDF", () => Buffer.from("%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF")],
    ["a TIFF", () => flat(9, 9).tiff().toBuffer()],
    ["an AVIF, which is HEIC's family", () => flat(9, 9).avif().toBuffer()],
    ["nothing at all", () => new Uint8Array()],
    ["the first bytes of a JPEG and then nonsense", () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(500, 7)])],
    ["the first bytes of a GIF and then nonsense", () => Buffer.from("GIF89a then nothing that makes sense")],
    ["RIFF that isn't a picture", () => Buffer.from("RIFF\0\0\0\0WAVEfmt ")],
    ["a JPEG cut in half", async () => cut(await noise().jpeg().toBuffer())],
    ["a progressive JPEG cut in half", async () => cut(await noise().jpeg({ progressive: true }).toBuffer())],
    ["a PNG cut in half", async () => cut(await noise().png().toBuffer())],
    ["a WebP cut in half", async () => cut(await noise().webp().toBuffer())],
    ["a GIF cut in half", async () => cut(await noise().gif().toBuffer())],
  ];

  for (const [name, bytes] of others) test(name, async () => refused(await bytes(), "not-a-picture"));

  test("sharp never reads a file that doesn't start like one of the four kinds", async () => {
    const files = [Buffer.from(svg), await flat(9, 9).tiff().toBuffer(), await flat(9, 9).avif().toBuffer(), Buffer.from("%PDF-1.7")];
    const read = vi.spyOn(sharp.prototype, "metadata");
    for (const bytes of files) await refused(bytes, "not-a-picture");
    expect(read).not.toHaveBeenCalled();
    read.mockRestore();
  });

  test("a file over 10 MB, and not one of exactly 10 MB", async () => {
    const jpeg = await small();
    // Bytes after the end of a JPEG are ignored, so these are the same picture at other sizes.
    const padded = (size: number) => Buffer.concat([jpeg, Buffer.alloc(size - jpeg.length)]);
    await refused(padded(limits.imageBytes + 1), "too-big");
    expect(await added(padded(limits.imageBytes))).toMatchObject({ width: 30 });
  });

  test("a PNG of 1 kB that says it is 50,000 wide", async () => {
    const png = Buffer.from(await flat(10, 10).png().toBuffer());
    // Width is the first number of the header part, and the check sum after it has to fit.
    png.writeUInt32BE(50_000, 16);
    png.writeUInt32BE(50_000, 20);
    png.writeUInt32BE(crc32(png.subarray(12, 29)), 29);
    expect(png.length).toBeLessThan(1000);
    await refused(png, "too-big");
  });

  test("more than 40 megapixels, and not exactly 40", async () => {
    await refused(await flat(8000, 5001).png().toBuffer(), "too-big");
    expect(await added(await flat(8000, 5000).png().toBuffer())).toMatchObject({ width: 1600, height: 1000 });
  }, 30_000);

  test("an animation whose frames are more than 40 megapixels together", async () => {
    await refused(await animation(1000, 1000, 41).gif().toBuffer(), "too-big");
  }, 60_000);

  for (const kind of ["gif", "webp"] as const) {
    test(`an animated ${kind} with more than ${mostFrames} frames`, async () => {
      await refused(await animation(4, 4, mostFrames + 1).toFormat(kind).toBuffer(), "too-big");
    }, 60_000);
  }
});

describe("storing", () => {
  test("the file is there before the row", async () => {
    let rowsAtPut = -1;
    storage.when.on = async (method) => {
      if (method === "PUT") rowsAtPut = (await rows()).length;
    };
    await added(await small());
    expect(rowsAtPut).toBe(0);
    expect(await rows()).toHaveLength(1);
  });

  test("a storage that fails leaves no row", async () => {
    storage.when.fail = "PUT";
    await expect(addImage(ana, await small())).rejects.toThrow("answered 500");
    expect(await rows()).toEqual([]);
  });

  test("a row that fails takes its file with it", async () => {
    await expect(addImage(person("nobody", "No Row"), await small())).rejects.toThrow();
    expect(storage.asked.map((one) => one.split(" ")[0])).toEqual(["PUT", "DELETE"]);
    expect(kept()).toEqual([]);
  });

  test("pictures are worked on one after the other, also after one that failed", async () => {
    const real = sharp.prototype.toBuffer;
    let working = 0;
    let most = 0;
    const spy = vi.spyOn(sharp.prototype, "toBuffer").mockImplementation(async function (this: unknown, ...args: unknown[]) {
      most = Math.max(most, ++working);
      try {
        await new Promise((done) => setTimeout(done, 20));
        return await real.apply(this, args);
      } finally {
        working--;
      }
    });
    const jpeg = await flat(30, 20).jpeg().toBuffer({ resolveWithObject: false });
    most = 0;
    const results = await Promise.all([jpeg, jpeg.subarray(0, 100), jpeg, jpeg].map((bytes) => addImage(ana, bytes)));
    spy.mockRestore();
    expect(results.map((result) => "id" in result)).toEqual([true, false, true, true]);
    expect(most).toBe(1);
  });
});

describe("a member's 100 MB", () => {
  const full = (rest = 10) => limits.imageBytesPerMember - rest;

  test("no room left: refused, and nothing stays behind", async () => {
    await there(id("a"), { bytes: full() });
    expect(await addImage(ana, await small())).toEqual({ problem: "no-space" });
    expect(await rowIds()).toEqual([id("a")]);
    expect(kept()).toEqual([id("a")]);
  });

  test("another member's pictures don't count", async () => {
    await there(id("a"), { member: budi, bytes: full(), age: 48 * hour });
    await added(await small());
    expect(await rows()).toHaveLength(2);
    expect(kept()).toContain(id("a"));
  });

  test("making room never touches another member's pictures, used or not", async () => {
    await there(id("a"), { bytes: full(), age: 25 * hour });
    await there(id("b"), { member: budi, age: 25 * hour });
    await there(id("c"), { member: budi, age: 25 * hour });
    await course(budi, [id("b")]);
    const result = await added(await small());
    expect(kept()).toEqual([id("b"), id("c"), result.id].sort());
    expect(await rowIds()).toEqual([id("b"), id("c"), result.id].sort());
  });

  test("a picture added a minute ago and not saved yet is still there after the next upload", async () => {
    await there(id("a"), { bytes: full(), age: 60_000 });
    await there(id("b"), { bytes: 10, age: 23 * hour });
    expect(await addImage(ana, await small())).toEqual({ problem: "no-space" });
    expect(kept()).toEqual([id("a"), id("b")]);
  });

  test("older ones that no lesson uses make room, the ones in use don't", async () => {
    await there(id("a"), { bytes: full(1000), age: 25 * hour });
    await there(id("b"), { bytes: 990, age: 25 * hour });
    await course(ana, [id("b")], "draft");
    const result = await added(await small());
    expect(kept()).toEqual([id("b"), result.id].sort());
    expect(await rowIds()).toEqual([id("b"), result.id].sort());
  });

  test("an old one that was taken out of a lesson just now makes room at once, as the page says it does", async () => {
    await there(id("a"), { bytes: full(), age: 25 * hour, unused: 0 });
    const result = await added(await small());
    expect(await rowIds()).toEqual([result.id]);
  });

  test("they are removed also when the new one still doesn't fit", async () => {
    await there(id("a"), { bytes: full(), age: 25 * hour });
    await there(id("b"), { bytes: 5, age: 25 * hour });
    await course(ana, [id("a")]);
    await there(id("c"), { bytes: 5 });
    expect(await addImage(ana, await small())).toEqual({ problem: "no-space" });
    expect(kept()).toEqual([id("a"), id("c")]);
    expect(await rowIds()).toEqual([id("a"), id("c")]);
  });

  // The database in this test has one connection, so uploads can't overlap here. That the lock holds with a real
  // Postgres was tried by hand: docs/decisions/012-images.md.
  test("the member's row is locked before the space is counted", async () => {
    const asked = await askedInside(db, async () => added(await small()));
    expect(asked[0]).toMatch(/from "members".*for update/);
    expect(asked[1]).toMatch(/sum\("bytes"\).*from "images"/);
  });
});

describe("who may see a picture", () => {
  const seenBy = async () => Promise.all([undefined, ana, budi, sari].map(async (member) => Boolean(await readImage(id("a"), member))));
  const onlyItsMember = [false, true, false, false];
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
    expect(await seenBy()).toEqual([true, true, true, true]);
    await db.update(courses).set({ status: "unpublished", takenOffAt: new Date() }).where(eq(courses.id, made));
    expect(await seenBy()).toEqual(onlyItsMember);
  });

  test("pasted into someone else's published course: still only its member", async () => {
    await course(budi, [id("a")]);
    expect(await seenBy()).toEqual(onlyItsMember);
  });

  test("another picture's lesson, an unknown id and an id that isn't one show nothing", async () => {
    await course(ana, [id("b")]);
    expect(await seenBy()).toEqual(onlyItsMember);
    for (const asked of [id("b"), "", "..", `${id("a")}/../x`, id("A"), `${id("a")}' or 1=1 --`]) expect(await readImage(asked, ana)).toBeUndefined();
  });
});

describe("cleaning up", () => {
  test("removes what no lesson of its member uses and is old enough", async () => {
    await there(id("a"), { age: 8 * day, bytes: 11 });
    await there(id("b"), { age: 8 * day, bytes: 22 });
    await there(id("c"), { age: 8 * day });
    await there(id("d"), { age: 6 * day });
    await there(id("e"), { age: 8 * day, member: budi });
    await course(ana, [id("c")], "draft");
    // Someone else's lesson doesn't keep it.
    await course(budi, [id("a"), id("e")]);
    expect(await cleanImages({ unusedSince: new Date(Date.now() - 7 * day) })).toEqual({ removed: 2, bytes: 33, filesLeft: 0 });
    expect(kept()).toEqual([id("c"), id("d"), id("e")]);
    expect(await rowIds()).toEqual([id("c"), id("d"), id("e")]);
  });

  test("an old picture that was taken out of a lesson yesterday stays, to be pasted into another", async () => {
    await there(id("a"), { age: 30 * day, unused: day });
    await there(id("b"), { age: 30 * day, unused: 8 * day });
    await cleanImages({ unusedSince: new Date(Date.now() - 7 * day) });
    expect(await rowIds()).toEqual([id("a")]);
  });

  test("the row goes before the file, and a file that stays is counted", async () => {
    await there(id("a"), { age: hour });
    let rowsAtDelete = -1;
    storage.when.on = async (method) => {
      if (method === "DELETE") rowsAtDelete = (await rows()).length;
    };
    storage.when.fail = "DELETE";
    expect(await cleanImages({ unusedSince: new Date() })).toEqual({ removed: 1, bytes: 100, filesLeft: 1 });
    expect(rowsAtDelete).toBe(0);
  });
});
