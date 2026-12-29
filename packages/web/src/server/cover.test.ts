import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { limits } from "../limits";
import { adminCourses, takeOff } from "./admin";
import { catalogFront, listPublished, publishedCourse, publishedLesson } from "./courses";
import { askedInside, useTestDatabase } from "./db/for-tests";
import { chapters, courses, images, lessons, members, topics } from "./db/schema";
import { addImage, cleanImages, readImage } from "./images";
import type { Member } from "./permissions";
import { startTestStorage } from "./storage-for-tests";
import { deleteCourse, myCourse, myCourses, publish, saveCourse, saveCover, unpublish, type CoverChoice, type Saving } from "./writing";

const store = vi.hoisted(() => ({ settings: {} as Record<string, string> }));
vi.mock("./settings", () => ({ settings: () => store.settings }));

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let storage: Awaited<ReturnType<typeof startTestStorage>>;
beforeAll(async () => {
  storage = await startTestStorage();
  Object.assign(store.settings, storage.settings);
  db = await useTestDatabase();
}, 30_000);
afterAll(() => storage.stop());
beforeEach(async () => {
  storage.reset();
  await db.execute(sql`truncate topics, courses, chapters, lessons, members, images restart identity cascade`);
  await db.insert(topics).values({ name: "Design", position: 10 });
  await db.insert(members).values([ana, budi, sari].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })));
});

const person = (id: string, name: string, isAdmin = false): Member => ({ id, name, image: null, role: "mentor", isAdmin });
const ana = person("ana", "Ana");
const budi = person("budi", "Budi");
const sari = person("sari", "Sari", true);

const hour = 3_600_000;
const day = 24 * hour;
const id = (letter: string) => letter.repeat(32);
type Status = "draft" | "published" | "unpublished";

/** A picture that is already there, without the work of making one. */
async function there(picture: string, { member = ana, bytes = 100, age = 0 } = {}) {
  const at = new Date(Date.now() - age);
  await db.insert(images).values({ id: picture, memberId: member.id, width: 30, height: 20, bytes, createdAt: at, lastUsedAt: at });
  storage.files.set(picture, Buffer.from(picture));
  return picture;
}

/** A course of this member that can be published: a description and one lesson with words. */
async function course(member = ana, status: Status = "draft", title = "Git") {
  const [made] = await db
    .insert(courses)
    .values({ title, description: "Save your work", level: "Beginner", topicId: 1, authorName: member.name, authorId: member.id, status, publishedAt: status === "draft" ? null : new Date("2020-05-05") })
    .returning();
  const [chapter] = await db.insert(chapters).values({ courseId: made!.id, title: "One", position: 0 }).returning();
  await db.insert(lessons).values({ chapterId: chapter!.id, title: "L", position: 0, body: { type: "doc" } });
  return made!.id;
}

const row = async (course: number) => (await db.select().from(courses).where(eq(courses.id, course)))[0]!;
const rowIds = async () => (await db.select().from(images)).map((image) => image.id).sort();
const kept = () => [...storage.files.keys()].sort();
const usedAt = async (picture: string) => (await db.select().from(images).where(eq(images.id, picture)))[0]!.lastUsedAt.getTime();

let saves = 0;
const saveId = () => `cover-save-${++saves}`;
const placed = (picture = id("a"), at: Partial<NonNullable<CoverChoice["picture"]>> = {}) => ({ id: picture, across: 20, down: 80, zoom: 1.5, ...at });
async function cover(course: number, change: Partial<Saving & CoverChoice> = {}, member = ana) {
  return saveCover(member, course, { cover: "indigo", picture: placed(), revision: (await row(course)).revision, save: saveId(), by: "hand", ...change });
}
const shown = (picture = id("a"), at = {}) => ({ id: picture, src: `/images/${picture}`, width: 30, height: 20, across: 20, down: 80, zoom: 1.5, ...at });
const seenBy = async (picture = id("a")) => Promise.all([undefined, ana, budi, sari].map(async (member) => Boolean(await readImage(picture, member))));
const onlyAna = [false, true, false, false];
const everyone = [true, true, true, true];

describe("saving and reading", () => {
  test("an uploaded picture becomes the cover, with its size and where it sits", async () => {
    const made = await course();
    const added = await addImage(ana, await sharp({ create: { width: 3200, height: 1000, channels: 3, background: "red" } }).png().toBuffer());
    if ("problem" in added) throw new Error(added.problem);
    const picture = { id: added.id, src: `/images/${added.id}`, width: 1600, height: 500, across: 20, down: 80, zoom: 1.5 };
    expect(await cover(made, { picture: placed(added.id), cover: "sky" })).toEqual({ ok: true, revision: 1, picture });
    expect(await myCourse(ana, made)).toMatchObject({ details: { cover: "sky" }, picture, revision: 1 });
    expect(await myCourses(ana)).toMatchObject([{ cover: "sky", picture }]);
  });

  test("every place that gives a course for a card or a page gives the picture, and null without one", async () => {
    await there(id("a"));
    const [withOne, without] = [await course(ana, "published", "Git"), await course(ana, "published", "Gimp")];
    await cover(withOne);
    const both = (list: { id: number; picture: unknown }[]) => Object.fromEntries(list.map((one) => [one.id, one.picture]));
    const wanted = { [withOne]: shown(), [without]: null };
    expect(both((await listPublished()).courses)).toEqual(wanted);
    expect(both((await listPublished({ search: "gi" })).courses)).toEqual(wanted);
    expect(both((await catalogFront()).shelves.flatMap((shelf) => shelf.courses))).toEqual(wanted);
    expect(both((await adminCourses(sari, "published")).courses)).toEqual(wanted);
    expect(both(await myCourses(ana))).toEqual(wanted);
    expect((await publishedCourse(withOne))!.picture).toEqual(shown());
    expect((await publishedCourse(without))!.picture).toBeNull();
    const lesson = (await db.select().from(lessons).orderBy(lessons.id))[0]!;
    expect((await publishedLesson(withOne, lesson.id))!.course.picture).toEqual(shown());
    expect((await myCourse(ana, without))!.picture).toBeNull();
  });

  test("moving it and zooming it keeps the picture", async () => {
    await there(id("a"), { age: hour });
    const made = await course();
    await cover(made);
    const before = await usedAt(id("a"));
    expect(await cover(made, { picture: placed(id("a"), { across: 0, down: 100, zoom: 3 }) })).toEqual({ ok: true, revision: 2, picture: shown(id("a"), { across: 0, down: 100, zoom: 3 }) });
    expect(await usedAt(id("a"))).toBe(before);
  });

  test("saving the rest of the course leaves the picture alone", async () => {
    await there(id("a"));
    const made = await course();
    await cover(made);
    const now = (await myCourse(ana, made))!;
    const outline = now.outline.map((chapter) => ({ id: chapter.id, title: chapter.title, lessons: chapter.lessons.map(({ id, title }) => ({ id, title })) }));
    expect(await saveCourse(ana, made, { details: { ...now.details, title: "Renamed", picture: null } as never, outline, revision: now.revision, save: saveId(), by: "hand" })).toMatchObject({ ok: true });
    expect((await myCourse(ana, made))!.picture).toEqual(shown());
  });

  for (const [name, at, wanted] of [
    ["below", { across: -1, down: -1e308, zoom: 0 }, { across: 0, down: 0, zoom: 1 }],
    ["above", { across: 100.001, down: 1e308, zoom: 1000 }, { across: 100, down: 100, zoom: 3 }],
    ["inside", { across: 33.25, down: 0.5, zoom: 2.05 }, { across: 33.25, down: 0.5, zoom: 2.05 }],
  ] as const) {
    test(`numbers ${name} the limits`, async () => {
      await there(id("a"));
      const made = await course();
      expect(await cover(made, { picture: placed(id("a"), at) })).toMatchObject({ ok: true, picture: wanted });
      expect(await row(made)).toMatchObject({ coverAcross: wanted.across, coverDown: wanted.down, coverZoom: wanted.zoom });
    });
  }
});

describe("what is refused", () => {
  const nothingChanged = async (made: number, change: Partial<Saving & CoverChoice>, why: string) => {
    const before = await row(made);
    expect(await cover(made, change)).toEqual({ ok: false, why });
    expect(await row(made)).toEqual(before);
  };

  const hostile: [string, unknown][] = [
    ...(["across", "down", "zoom"] as const).flatMap((key) =>
      [NaN, Infinity, -Infinity, "50", null, undefined, {}, [1], true].map((value): [string, unknown] => [`${key} ${String(value)} (${typeof value})`, { ...placed(), [key]: value }]),
    ),
    ["no id", { across: 1, down: 1, zoom: 1 }],
    ["an id that is a number", { ...placed(), id: 7 }],
    ["an id with a NUL", { ...placed(), id: `${"a".repeat(31)}\0` }],
    ["an address for an id", { ...placed(), id: "https://elsewhere.example/x.png" }],
    ["a picture that isn't there", placed(id("f"))],
    ["another member's picture", placed(id("b"))],
    ["text", "a.png"],
    ["nothing said", undefined],
  ];
  test.each(hostile)("%s", async (_, picture) => {
    await there(id("a"));
    await there(id("b"), { member: budi });
    const made = await course();
    await nothingChanged(made, { picture: picture as never }, "invalid");
  });

  test.each(["pdf", "docx", "txt", "md", "csv", "zip", ""])("a file of their own for a picture, here a %j", async (kind) => {
    await there(id("a"));
    await db.insert(images).values({ id: id("c"), memberId: ana.id, width: 0, height: 0, bytes: 100, kind });
    storage.files.set(id("c"), Buffer.from("%PDF-1.4"));
    const made = await course();
    await nothingChanged(made, { picture: placed(id("c")) }, "invalid");
    // Also not in place of a picture that is the cover already, and the picture stays the cover.
    expect(await cover(made)).toMatchObject({ ok: true });
    await nothingChanged(made, { picture: placed(id("c")) }, "invalid");
    expect((await row(made)).coverImage).toBe(id("a"));
  });

  test("a file never becomes a cover that readers are shown", async () => {
    await db.insert(images).values({ id: id("c"), memberId: ana.id, width: 0, height: 0, bytes: 100, kind: "pdf" });
    storage.files.set(id("c"), Buffer.from("%PDF-1.4"));
    const made = await course(ana, "published");
    expect(await cover(made, { picture: placed(id("c")) })).toEqual({ ok: false, why: "invalid" });
    expect((await publishedCourse(made))!.picture).toBeNull();
    expect(await seenBy(id("c"))).toEqual([false, false, false, false]);
  });

  test("a default cover the kit doesn't have", async () => {
    await there(id("a"));
    await nothingChanged(await course(), { cover: "rainbow" as never }, "invalid");
  });

  test("a save that doesn't say how, or where it started", async () => {
    await there(id("a"));
    const made = await course();
    for (const change of [{ by: "timer" }, { revision: -1 }, { revision: "0" }, { save: "x" }]) await nothingChanged(made, change as never, "invalid");
  });

  test("a stranger, an admin and a course that isn't there", async () => {
    await there(id("a"), { member: budi });
    await there(id("c"), { member: sari });
    const made = await course(ana, "published");
    const before = await row(made);
    expect(await cover(made, { picture: placed(id("a")) }, budi)).toEqual({ ok: false, why: "gone" });
    expect(await cover(made, { picture: placed(id("c")) }, sari)).toEqual({ ok: false, why: "gone" });
    expect(await saveCover(ana, 999, { cover: "indigo", picture: null, revision: 0, save: saveId(), by: "hand" })).toEqual({ ok: false, why: "gone" });
    expect(await row(made)).toEqual(before);
  });

  test("a page that is behind", async () => {
    await there(id("a"));
    const made = await course();
    await cover(made);
    await nothingChanged(made, { revision: 0, picture: null }, "changed");
  });

  test("the database itself refuses a placing outside the limits, and a picture that isn't there", async () => {
    const made = await course();
    for (const values of [{ coverAcross: -1 }, { coverDown: 101 }, { coverZoom: 0.5 }, { coverZoom: 3.5 }, { coverImage: id("f") }]) {
      await expect(db.update(courses).set(values).where(eq(courses.id, made))).rejects.toThrow();
    }
  });
});

describe("a published course changes only by hand", () => {
  test("uploading changes nothing readers see, and saving by itself is refused", async () => {
    await there(id("a"));
    await there(id("b"));
    const made = await course(ana, "published");
    await cover(made);
    // Uploaded, not saved: still the old one, and the new one is its author's only.
    expect((await publishedCourse(made))!.picture).toEqual(shown());
    expect(await seenBy(id("b"))).toEqual(onlyAna);
    for (const picture of [placed(id("b")), placed(id("a"), { across: 1 }), null]) {
      expect(await cover(made, { picture, cover: "sky", by: "itself" })).toEqual({ ok: false, why: "published" });
    }
    expect(await row(made)).toMatchObject({ coverImage: id("a"), coverAcross: 20, cover: "indigo", revision: 1 });
    expect(await cover(made, { picture: placed(id("b")) })).toMatchObject({ ok: true });
    expect(await seenBy(id("b"))).toEqual(everyone);
    expect(await seenBy(id("a"))).toEqual(onlyAna);
  });

  test("a draft and an unpublished course save by themselves", async () => {
    await there(id("a"));
    for (const status of ["draft", "unpublished"] as const) expect(await cover(await course(ana, status), { by: "itself" })).toMatchObject({ ok: true });
  });
});

describe("who may see a cover", () => {
  test("its author only until published, and again after unpublishing or taking off", async () => {
    await there(id("a"));
    const made = await course();
    await cover(made);
    expect(await seenBy()).toEqual(onlyAna);
    await publish(ana, made);
    expect(await seenBy()).toEqual(everyone);
    await unpublish(ana, made);
    expect(await seenBy()).toEqual(onlyAna);
    await publish(ana, made);
    await takeOff(sari, made);
    // Nobody but the author can load the picture of a course that was taken off, so the admin's list doesn't name it.
    expect((await adminCourses(sari, "taken-off")).courses.map((one) => one.picture)).toEqual([null]);
    expect(await seenBy()).toEqual(onlyAna);
  });

  test("a published course of someone else showing it doesn't make it public", async () => {
    await there(id("a"));
    const theirs = await course(budi, "published");
    // No function does this. The rule holds also if a row ever said so.
    await db.update(courses).set({ coverImage: id("a") }).where(eq(courses.id, theirs));
    expect(await seenBy()).toEqual(onlyAna);
  });

  test("the cover of a published course doesn't show another picture", async () => {
    await there(id("a"));
    await there(id("b"));
    await cover(await course(ana, "published"));
    expect(await seenBy(id("b"))).toEqual(onlyAna);
  });
});

describe("cleaning up", () => {
  const clean = () => cleanImages({ unusedSince: new Date(Date.now() - 7 * day) });

  for (const status of ["draft", "published", "unpublished"] as const) {
    test(`the cover of a course that is ${status} stays, however old`, async () => {
      await there(id("a"), { age: 30 * day });
      await there(id("b"), { age: 30 * day });
      await cover(await course(ana, status));
      expect(await clean()).toEqual({ removed: 1, bytes: 100, filesLeft: 0 });
      expect(await rowIds()).toEqual([id("a")]);
      expect(kept()).toEqual([id("a")]);
    });
  }

  test("also the previous version's clean-up, which only deletes rows, leaves it", async () => {
    await there(id("a"), { age: 30 * day });
    await cover(await course());
    expect(await db.delete(images).returning({ id: images.id })).toEqual([]);
    expect(await rowIds()).toEqual([id("a")]);
  });

  test("a member who runs out of space doesn't lose a cover", async () => {
    await there(id("a"), { age: 2 * day, bytes: limits.imageBytesPerMember });
    await cover(await course());
    expect(await addImage(ana, await sharp({ create: { width: 9, height: 9, channels: 3, background: "red" } }).png().toBuffer())).toEqual({ problem: "no-space" });
    expect(await rowIds()).toEqual([id("a")]);
    expect(kept()).toEqual([id("a")]);
  });

  for (const [name, leave] of [
    ["replaced", (made: number) => cover(made, { picture: placed(id("b")) })],
    ["removed", (made: number) => cover(made, { picture: null })],
    ["gone with its course", (made: number) => deleteCourse(ana, made)],
  ] as const) {
    test(`a picture that is ${name} stays 7 more days, then neither row nor file is left`, async () => {
      await there(id("a"), { age: 30 * day });
      await there(id("b"));
      const made = await course();
      await cover(made);
      expect(await leave(made)).toMatchObject({ ok: true });
      expect(Date.now() - (await usedAt(id("a")))).toBeLessThan(hour);
      await clean();
      expect(await rowIds()).toContain(id("a"));
      await db.update(images).set({ lastUsedAt: new Date(Date.now() - 8 * day) });
      await clean();
      expect(await rowIds()).not.toContain(id("a"));
      expect(kept()).not.toContain(id("a"));
      expect(kept()).toEqual(await rowIds());
    });
  }

  test("removing the picture puts the placing back and keeps the default cover chosen", async () => {
    await there(id("a"));
    const made = await course();
    await cover(made);
    expect(await cover(made, { picture: null, cover: "soft" })).toEqual({ ok: true, revision: 2, picture: null });
    expect(await row(made)).toMatchObject({ cover: "soft", coverImage: null, coverAcross: 50, coverDown: 50, coverZoom: 1 });
  });
});

describe("twice at the same moment", () => {
  test("two uploads with room for one: one is stored, and nothing is left of the other", async () => {
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "blue" } }).png().toBuffer();
    const first = await addImage(budi, png);
    if ("problem" in first) throw new Error(first.problem);
    const size = storage.files.get(first.id)!.length;
    await there(id("c"), { bytes: limits.imageBytesPerMember - size });
    const results = await Promise.all([addImage(ana, png), addImage(ana, png)]);
    expect(results.filter((result) => "id" in result)).toHaveLength(1);
    expect(results.filter((result) => "problem" in result)).toEqual([{ problem: "no-space" }]);
    expect(await rowIds()).toHaveLength(3);
    expect(kept()).toEqual((await rowIds()).filter((one) => one !== id("c")).concat(id("c")).sort());
  });

  test("two covers from the same page: one wins, the other is told, and its picture is cleaned up later", async () => {
    await there(id("a"));
    await there(id("b"));
    const made = await course();
    const both = await Promise.all([cover(made, { revision: 0, picture: placed(id("a")) }), cover(made, { revision: 0, picture: placed(id("b")) })]);
    expect(both.filter((one) => one.ok)).toHaveLength(1);
    expect(both.find((one) => !one.ok)).toEqual({ ok: false, why: "changed" });
    const won = (await row(made)).coverImage!;
    await cleanImages({ unusedSince: new Date(Date.now() + 1000) });
    expect(await rowIds()).toEqual([won]);
    expect(kept()).toEqual([won]);
  });

  test("a lost answer: the same save again changes nothing", async () => {
    await there(id("a"));
    const made = await course(ana, "published");
    const once = { revision: 0, save: "the-same-save" };
    expect(await cover(made, once)).toEqual({ ok: true, revision: 1, picture: shown() });
    const before = await row(made);
    expect(await cover(made, once)).toEqual({ ok: true, revision: 1, picture: shown() });
    expect(await row(made)).toEqual(before);
  });

  test("the course and then the picture are locked before the course says it shows it", async () => {
    await there(id("a"));
    const made = await course();
    const asked = await askedInside(db, () => saveCover(ana, made, { cover: "indigo", picture: placed(), revision: 0, save: saveId(), by: "hand" }));
    const at = (pattern: RegExp) => asked.findIndex((one) => pattern.test(one));
    expect(at(/from "courses".*for update/)).toBe(0);
    expect(at(/from "images".*for update/)).toBeGreaterThan(0);
    expect(at(/from "images".*for update/)).toBeLessThan(at(/^update "courses"/));
  });
});
