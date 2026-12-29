import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { PUT } from "../app/api/my-mentorship/profile/route";
import { limits } from "../limits";
import { useTestDatabase } from "./db/for-tests";
import { members, mentorProfiles, mentorTopics, topics } from "./db/schema";
import { currentMember } from "./member";
import { hasMentorPage, myMentorPage, publicMentor, saveMentorPage } from "./mentors";
import { NotAllowed, type Member } from "./permissions";

vi.mock("./settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("./member", () => ({ currentMember: vi.fn() }));

const member = (id: string, more: Partial<Member> = {}): Member => ({ id, name: id, image: null, role: "mentor", isAdmin: false, ...more });
const [ana, budi, wulan] = [member("ana"), member("budi"), member("wulan", { role: "student" })];
const words = {
  headline: "Backend developer",
  bio: "I look after databases.\n\nBring your query.",
  languages: ["Indonesian", "English"],
  topics: [1, 2],
  timeZone: "Asia/Jakarta",
  sessionMinutes: 45,
  meetingUrl: "https://meet.example.org/ana",
  bookingNote: "Send me your query.",
  open: true,
};
let saves = 0;
const from = (revision: number, more: object = {}) => ({ ...words, ...more, revision, save: `save-number-${++saves}`, by: "hand" });
const invalid = { ok: false, why: "invalid" };

let db: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  db = await useTestDatabase();
}, 30_000);
beforeEach(async () => {
  vi.mocked(currentMember).mockResolvedValue(ana);
  await db.execute(sql`truncate members, mentor_profiles, mentor_topics, topics restart identity cascade`);
  await db.insert(topics).values(["Backend", "DevOps", "Hidden", "Four", "Five", "Six", "Seven"].map((name, at) => ({ name, position: 100 - at, hidden: name === "Hidden" })));
  await db.insert(members).values([ana, budi, wulan].map(({ id, name, role }) => ({ id, name, role, email: `${id}@example.com` })));
});
const change = (id: string, to: Partial<typeof mentorProfiles.$inferInsert>) => db.update(mentorProfiles).set(to).where(eq(mentorProfiles.memberId, id));

describe("saving", () => {
  test("the first save makes the page, and the next one changes it", async () => {
    expect(await myMentorPage(ana)).toBeUndefined();
    expect(await saveMentorPage(ana, from(0))).toEqual({ ok: true, revision: 1 });
    // The topics in the admin's order: DevOps has the lower position.
    expect(await myMentorPage(ana)).toEqual({ ...words, topics: [{ id: 2, name: "DevOps" }, { id: 1, name: "Backend" }], suspended: false, revision: 1 });
    expect(await saveMentorPage(ana, from(1, { headline: "Database person", topics: [1, 4], open: false }))).toEqual({ ok: true, revision: 2 });
    expect(await myMentorPage(ana)).toMatchObject({ headline: "Database person", topics: [{ id: 4 }, { id: 1 }], open: false, revision: 2 });
    expect(await saveMentorPage(ana, from(2, { topics: [] }))).toEqual({ ok: true, revision: 3 });
    expect((await myMentorPage(ana))!.topics).toEqual([]);
  });

  test("it is cleaned, and nobody can lift a suspension or write for someone else along with it", async () => {
    await saveMentorPage(ana, from(0));
    await change("ana", { suspendedAt: new Date() });
    const typed = { headline: " Backend\n developer ", bio: "\n One \r\n\n\n\n two\0 ", languages: [" Indonesian ", "", "indonesian", "English"], topics: [1, 1], timeZone: "asia/jakarta", meetingUrl: " meet.example.org/ana ", bookingNote: " \n " };
    expect(await saveMentorPage(ana, from(1, { ...typed, suspendedAt: null, memberId: "budi" }))).toEqual({ ok: true, revision: 2 });
    expect(await myMentorPage(ana)).toMatchObject({ headline: "Backend developer", bio: "One\n\ntwo", languages: ["Indonesian", "English"], topics: [{ id: 1 }], timeZone: "Asia/Jakarta", meetingUrl: "https://meet.example.org/ana", bookingNote: "", suspended: true });
    expect(await db.$count(mentorProfiles)).toBe(1);
  });

  test("the longest texts fit, and one letter more doesn't", async () => {
    const link = (letters: number) => "https://example.org/".padEnd(letters, "a");
    const names = (amount: number, letters = 10) => Array.from({ length: amount }, (_, at) => `${at}`.padEnd(letters, "a"));
    const most = { headline: "a".repeat(limits.headline), bio: "a".repeat(limits.bio), bookingNote: "a".repeat(limits.bookingNote), meetingUrl: link(limits.link), languages: names(limits.languages, limits.language), topics: [1, 2, 4, 5, 6] };
    for (const [name, value] of Object.entries({ headline: `${most.headline}a`, bio: `${most.bio}a`, bookingNote: `${most.bookingNote}a`, meetingUrl: link(limits.link + 1), languages: names(limits.languages + 1), topics: [1, 2, 4, 5, 6, 7] })) {
      expect(await saveMentorPage(ana, from(0, { [name]: value })), name).toEqual(invalid);
    }
    expect(await saveMentorPage(ana, from(0, { languages: names(1, limits.language + 1) }))).toEqual(invalid);
    expect(await myMentorPage(ana)).toBeUndefined();
    expect(await saveMentorPage(ana, from(0, most))).toEqual({ ok: true, revision: 1 });
  });

  test.each([{ headline: " " }, { bio: "\u200b" }, { languages: [] }, { languages: ["", " "] }, { languages: "Indonesian" }, { timeZone: "" }, { timeZone: "+07:00" }, { timeZone: "Asia/Nowhere" }, { sessionMinutes: 50 }, { sessionMinutes: "30" }, { meetingUrl: "javascript:alert(1)" }, { meetingUrl: "my room" }, { open: "yes" }, { topics: [99] }, { topics: [1.5] }, { topics: ["1"] }, { revision: -1 }, { save: "" }])("%j is refused", async (wrong) => {
    expect(await saveMentorPage(ana, { ...from(0), ...wrong })).toEqual(invalid);
    expect(await db.$count(mentorProfiles)).toBe(0);
  });

  test("a hidden topic can't be picked, and one that is hidden later can stay", async () => {
    expect(await saveMentorPage(ana, from(0, { topics: [1, 3] }))).toEqual(invalid);
    await saveMentorPage(ana, from(0));
    await db.update(topics).set({ hidden: true }).where(eq(topics.id, 1));
    expect(await saveMentorPage(ana, from(1, { topics: [1, 4] }))).toEqual({ ok: true, revision: 2 });
    expect(await saveMentorPage(ana, from(2, { topics: [4] }))).toEqual({ ok: true, revision: 3 });
    expect(await saveMentorPage(ana, from(3, { topics: [1] }))).toEqual(invalid);
  });

  test("two tabs never overwrite each other, and the same save twice is one", async () => {
    const [one, two] = [from(0), from(0, { headline: "From the other tab" })];
    // Both are the first save, at the same moment.
    const answers = await Promise.all([saveMentorPage(ana, one), saveMentorPage(ana, two)]);
    expect(answers.map((answer) => answer.ok).sort()).toEqual([false, true]);
    expect(answers.find((answer) => !answer.ok)).toEqual({ ok: false, why: "changed" });
    const next = from(1, { headline: "Next" });
    expect([await saveMentorPage(ana, next), await saveMentorPage(ana, next)]).toEqual([{ ok: true, revision: 2 }, { ok: true, revision: 2 }]);
    expect(await saveMentorPage(ana, from(1))).toEqual({ ok: false, why: "changed" });
    expect(await saveMentorPage(ana, from(5))).toEqual({ ok: false, why: "changed" });
    expect(await myMentorPage(ana)).toMatchObject({ headline: "Next", revision: 2 });
  });

  test("each mentor has their own, and only a mentor has one", async () => {
    await saveMentorPage(ana, from(0));
    expect(await myMentorPage(budi)).toBeUndefined();
    await saveMentorPage(budi, from(0, { headline: "Budi", topics: [4] }));
    expect(await myMentorPage(ana)).toMatchObject({ headline: words.headline, topics: [{ id: 2 }, { id: 1 }] });
    await expect(saveMentorPage(wulan, from(0))).rejects.toThrow(NotAllowed);
    await expect(myMentorPage(wulan)).rejects.toThrow(NotAllowed);
    await expect(saveMentorPage(member("wulan", { role: "student", isAdmin: true }), from(0))).rejects.toThrow(NotAllowed);
  });

  test("the address saves for whoever asks, from this site only", async () => {
    const put = async (input: unknown, origin = "http://site.test") => (await PUT(new Request("http://site.test/", { method: "PUT", headers: { origin }, body: JSON.stringify(input) }))).status;
    expect([await put(from(0)), await put(from(0)), await put({}), await put(from(1), "http://other.test")]).toEqual([200, 409, 422, 403]);
    vi.mocked(currentMember).mockResolvedValue(wulan);
    expect(await put(from(0))).toBe(403);
    vi.mocked(currentMember).mockResolvedValue(undefined);
    expect(await put(from(1))).toBe(401);
    expect((await db.select().from(mentorProfiles)).map(({ memberId, revision }) => [memberId, revision])).toEqual([["ana", 1]]);
  });
});

describe("what everyone sees", () => {
  // Kept for one request on the site. Outside of one, React asks each time.
  test("is the page without the link to the call and the note", async () => {
    await saveMentorPage(ana, from(0));
    const { headline, bio, languages, timeZone, open } = words;
    expect(await publicMentor("ana")).toEqual({ id: "ana", name: "ana", headline, bio, languages, timeZone, open, topics: [{ id: 2, name: "DevOps" }, { id: 1, name: "Backend" }] });
    expect(await hasMentorPage("ana")).toBe(true);
  });

  test("is nothing without a page, without the role, while it is suspended, and for no member at all", async () => {
    const shown = async (id: string) => [await publicMentor(id), await hasMentorPage(id)];
    await saveMentorPage(ana, from(0));
    for (const id of ["budi", "wulan", "nobody", "", "ana ", "ana%", "a".repeat(100)]) expect(await shown(id), id).toEqual([undefined, false]);
    await change("ana", { suspendedAt: new Date() });
    expect(await shown("ana")).toEqual([undefined, false]);
    await change("ana", { suspendedAt: null });
    await db.update(members).set({ role: "student" }).where(eq(members.id, "ana"));
    expect(await shown("ana")).toEqual([undefined, false]);
    // With the role back, it is as it was.
    await db.update(members).set({ role: "mentor" }).where(eq(members.id, "ana"));
    expect((await publicMentor("ana"))!.headline).toBe(words.headline);
  });

  test("goes with the member", async () => {
    await saveMentorPage(ana, from(0));
    await db.delete(members).where(eq(members.id, "ana"));
    expect([await db.$count(mentorProfiles), await db.$count(mentorTopics)]).toEqual([0, 0]);
  });
});
