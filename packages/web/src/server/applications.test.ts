import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { POST } from "../app/api/mentor-applications/route";
import { limits } from "../limits";
import { apply, myApplication } from "./applications";
import { useTestDatabase } from "./db/for-tests";
import { members, mentorApplications } from "./db/schema";
import { currentMember } from "./member";
import { NotAllowed, type Member } from "./permissions";

vi.mock("./settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("./member", () => ({ currentMember: vi.fn() }));

const member = (id: string, more: Partial<Member> = {}): Member => ({ id, name: id, image: null, role: "student", isAdmin: false, ...more });
const [ana, budi] = [member("ana"), member("budi")];
const words = { headline: "Backend developer", bio: "I look after databases.\n\nI want to teach.", expertise: "SQL, Docker", portfolioUrl: "https://example.org/ana" };

let db: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  db = await useTestDatabase();
}, 30_000);
beforeEach(async () => {
  vi.mocked(currentMember).mockResolvedValue(ana);
  await db.execute(sql`truncate members, mentor_applications restart identity cascade`);
  await db.insert(members).values([ana, budi, member("sari")].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })));
});

const all = () => db.select().from(mentorApplications).orderBy(mentorApplications.id);
/** What an admin does. */
const answerIt = (status: "approved" | "declined", reviewNote = "") => db.update(mentorApplications).set({ status, reviewNote, reviewedBy: "sari", reviewedAt: new Date() }).where(eq(mentorApplications.status, "pending"));

describe("apply", () => {
  test("a student's application is kept as they wrote it, and waits", async () => {
    expect(await apply(ana, words)).toEqual({ ok: true });
    expect(await all()).toMatchObject([{ ...words, memberId: "ana", status: "pending", reviewedBy: null, reviewNote: "", reviewedAt: null }]);
  });

  test("it is cleaned, the link gets its https, and nobody can send an answer or a name along", async () => {
    expect(await apply(ana, { headline: " Backend\n developer ", bio: "\n One \r\n\n\n\n two\0 ", expertise: "SQL,\tDocker", portfolioUrl: " example.org/ana ", status: "approved", memberId: "budi", reviewNote: "Fine" })).toEqual({ ok: true });
    expect(await all()).toMatchObject([{ headline: "Backend developer", bio: "One\n\ntwo", expertise: "SQL, Docker", portfolioUrl: "https://example.org/ana", memberId: "ana", status: "pending", reviewNote: "" }]);
  });

  test("a link isn't needed", async () => {
    const { portfolioUrl, ...without } = words;
    expect(await apply(ana, without)).toEqual({ ok: true });
    expect(await apply(budi, { ...words, portfolioUrl: "  " })).toEqual({ ok: true });
    expect((await all()).map((one) => one.portfolioUrl)).toEqual(["", ""]);
    expect(portfolioUrl).not.toBe("");
  });

  test("the longest texts fit, and one letter more doesn't", async () => {
    const most = { headline: limits.headline, bio: limits.bio, expertise: limits.expertise };
    for (const [name, letters] of Object.entries(most)) expect(await apply(ana, { ...words, [name]: "a".repeat(letters + 1) }), name).toEqual({ ok: false, why: "invalid" });
    const link = (letters: number) => "https://example.org/".padEnd(letters, "a");
    expect(await apply(ana, { ...words, portfolioUrl: link(limits.link + 1) })).toEqual({ ok: false, why: "invalid" });
    expect(await all()).toEqual([]);
    expect(await apply(ana, { headline: "a".repeat(limits.headline), bio: "a".repeat(limits.bio), expertise: "a".repeat(limits.expertise), portfolioUrl: link(limits.link) })).toEqual({ ok: true });
  });

  test.each([undefined, null, "text", [], {}, { ...words, headline: "" }, { ...words, bio: " \n " }, { ...words, expertise: "\u200b" }, { ...words, headline: 5 }, { ...words, portfolioUrl: null }, { ...words, portfolioUrl: "javascript:alert(1)" }, { ...words, portfolioUrl: "my portfolio" }])("%j is refused", async (input) => {
    expect(await apply(ana, input)).toEqual({ ok: false, why: "invalid" });
    expect(await all()).toEqual([]);
  });

  test("the same one again is fine and stored once, also when both arrive together", async () => {
    expect(await Promise.all([apply(ana, words), apply(ana, words), apply(ana, { ...words, headline: ` ${words.headline} ` })])).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(await all()).toHaveLength(1);
  });

  test("another one while the first waits is refused, and the first stays as it was", async () => {
    await apply(ana, words);
    for (const other of [{ headline: "x" }, { bio: "x" }, { expertise: "x" }, { portfolioUrl: "" }]) expect(await apply(ana, { ...words, ...other }), JSON.stringify(other)).toEqual({ ok: false, why: "pending" });
    expect(await all()).toMatchObject([words]);
    // Someone else's doesn't count.
    expect(await apply(budi, words)).toEqual({ ok: true });
  });

  test("after a no they can ask again, and the old one stays with its answer", async () => {
    await apply(ana, words);
    await answerIt("declined", "Tell us more");
    expect(await apply(ana, words)).toEqual({ ok: true });
    expect((await all()).map(({ status, reviewNote }) => [status, reviewNote])).toEqual([["declined", "Tell us more"], ["pending", ""]]);
  });

  test("a mentor and an admin have nothing to ask", async () => {
    for (const who of [member("ana", { role: "mentor" }), member("ana", { isAdmin: true }), member("ana", { role: "mentor", isAdmin: true })]) await expect(apply(who, words)).rejects.toThrow(NotAllowed);
    // An admin made them a mentor after this request began, or their account is deleted.
    await db.update(members).set({ role: "mentor" }).where(eq(members.id, "ana"));
    await expect(apply(ana, words)).rejects.toThrow(NotAllowed);
    await expect(apply(member("gone"), words)).rejects.toThrow(NotAllowed);
    expect(await all()).toEqual([]);
  });
});

describe("myApplication", () => {
  test("is the last one they sent, with the answer, without who gave it, and never someone else's", async () => {
    expect(await myApplication(ana)).toBeUndefined();
    await apply(ana, words);
    await apply(budi, { ...words, headline: "Budi's" });
    expect(await myApplication(ana)).toEqual({ ...words, status: "pending", note: "", sentAt: expect.any(Date), answeredAt: null });
    await answerIt("declined", "Tell us more");
    expect(await myApplication(ana)).toEqual({ ...words, status: "declined", note: "Tell us more", sentAt: expect.any(Date), answeredAt: expect.any(Date) });
    await apply(ana, { ...words, headline: "Again" });
    expect(await myApplication(ana)).toMatchObject({ headline: "Again", status: "pending", note: "" });
    expect(await myApplication(budi)).toMatchObject({ headline: "Budi's", status: "declined" });
  });
});

describe("the database itself refuses", () => {
  const row = { ...words, memberId: "ana" };
  const constraint = (work: PromiseLike<unknown>) => Promise.resolve(work).then(() => "stored", (error: { cause?: { constraint?: string } }) => error.cause?.constraint);
  test("a second one that waits, an unknown state, and an answer without a date or the other way round", async () => {
    await db.insert(mentorApplications).values(row);
    expect(await constraint(db.insert(mentorApplications).values(row))).toBe("mentor_applications_one_pending");
    expect(await constraint(db.update(mentorApplications).set({ status: "maybe" as "pending" }))).toMatch(/^mentor_applications_(status_known|answered_has_date)$/);
    expect(await constraint(db.update(mentorApplications).set({ status: "approved" }))).toBe("mentor_applications_answered_has_date");
    expect(await constraint(db.update(mentorApplications).set({ reviewedAt: new Date() }))).toBe("mentor_applications_answered_has_date");
    expect(await constraint(db.insert(mentorApplications).values({ ...row, memberId: "nobody" }))).toBe("mentor_applications_member_id_members_id_fk");
  });
});

describe("POST /api/mentor-applications", () => {
  const post = async (body?: string, origin: string | null = "http://site.test") => {
    const response = await POST(new Request("http://site.test/api/mentor-applications", { method: "POST", body, headers: origin ? { origin } : {} }));
    expect(response.headers.get("cache-control")).toBe("no-store");
    return [response.status, await response.json()];
  };
  const text = JSON.stringify(words);

  test("nobody, a mentor and another site send nothing", async () => {
    for (const origin of [null, "null", "http://evil.example", "https://site.test"]) expect(await post(text, origin), String(origin)).toEqual([403, { ok: false, why: "other-site" }]);
    vi.mocked(currentMember).mockResolvedValue(undefined);
    expect(await post(text)).toEqual([401, { ok: false, why: "signed-out" }]);
    vi.mocked(currentMember).mockResolvedValue(member("ana", { role: "mentor" }));
    expect(await post(text)).toEqual([403, { ok: false, why: "not-allowed" }]);
    expect(await all()).toEqual([]);
  });

  test("a student sends one, once", async () => {
    expect(await post("not json")).toEqual([422, { ok: false, why: "invalid" }]);
    expect(await post()).toEqual([422, { ok: false, why: "invalid" }]);
    expect(await post(text)).toEqual([200, { ok: true }]);
    expect(await post(text)).toEqual([200, { ok: true }]);
    expect(await post(JSON.stringify({ ...words, bio: "Other" }))).toEqual([409, { ok: false, why: "pending" }]);
    expect(await all()).toHaveLength(1);
  });
});
