/** Signing in for real: the practice sign-in server as its own program, Better Auth, and a Postgres inside the test. */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { useTestDatabase } from "./db/for-tests";
import { accounts, courses, members, sessions, topics, verifications } from "./db/schema";

const site = "http://127.0.0.1:4999";
let practice: ChildProcess;
let issuer = "";
let database: Awaited<ReturnType<typeof useTestDatabase>>;
/** What the browser holds, as `currentMember` reads it. */
let browser = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...browser].map(([name, value]) => ({ name, value })), set: () => {} }),
  headers: async () => new Headers({ cookie: cookie() }),
}));

const cookie = () => [...browser].map(([name, value]) => `${name}=${value}`).join("; ");
function keep(response: Response) {
  for (const line of response.headers.getSetCookie()) {
    const [name = "", ...value] = line.split(";")[0]!.split("=");
    if (/max-age=0/i.test(line)) browser.delete(name);
    else browser.set(name, value.join("="));
  }
}

beforeAll(async () => {
  practice = spawn(process.execPath.includes("bun") ? "node" : process.execPath, [resolve("deploy/practice/sign-in.mjs")], { env: { ...process.env, PORT: "0" } });
  const port = await new Promise<string>((done, fail) => {
    practice.stdout!.on("data", (text) => done(/port (\d+)/.exec(String(text))![1]!));
    practice.on("error", fail);
    practice.on("exit", (code) => fail(new Error(`The practice server stopped (${code})`)));
  });
  issuer = `http://127.0.0.1:${port}`;
  Object.assign(process.env, {
    DATABASE_URL: "postgres://unused@127.0.0.1:1/unused",
    S3_ENDPOINT: "http://127.0.0.1:1",
    S3_REGION: "us-east-1",
    S3_BUCKET: "images",
    S3_ACCESS_KEY_ID: "x",
    S3_SECRET_ACCESS_KEY: "x",
    SITE_ADDRESS: site,
    AUTH_SECRET: "4f9c2a7d1e8b5c3f6a0d9e2b7c4f1a8d",
    SIGN_IN_ISSUER: issuer,
    GOOGLE_CLIENT_ID: "practice",
    GOOGLE_CLIENT_SECRET: "practice",
    ADMIN_EMAILS: " Sari@Practice.Example ,boss@example.org",
  });
  database = await useTestDatabase();
  // Starting a program and a database takes longer than the usual 10 s when every test file runs at once.
}, 60_000);
afterAll(() => void practice.kill());

// Each sign-in is several round trips, and the tests build on each other: one that is cut off on a busy PC fails the rest.
vi.setConfig({ testTimeout: 30_000 });

type Choice = { person: string; name?: string; as?: string };

/** Presses the button on /sign-in, picks someone at the practice server, and follows it back. */
async function signIn(choice: Choice, next = "/my-courses") {
  const { signInAuth, signInRequest } = await import("./auth");
  const started = await signInAuth().api.signInSocial({ body: signInRequest(next), headers: new Headers(), asResponse: true });
  keep(started);
  const { url } = (await started.json()) as { url: string };
  const at = new URL(url);
  expect(`${at.origin}${at.pathname}`).toBe(`${issuer}/authorize`);
  const answered = await fetch(`${issuer}/authorize`, { method: "POST", redirect: "manual", body: new URLSearchParams({ ...Object.fromEntries(at.searchParams), ...choice }) });
  const back = answered.headers.get("location")!;
  expect(back.startsWith(`${site}/api/auth/callback/google?`)).toBe(true);
  const arrived = await signInAuth().handler(new Request(back, { headers: { cookie: cookie() } }));
  keep(arrived);
  return { location: arrived.headers.get("location"), status: arrived.status, asked: at };
}

async function who() {
  // A new copy each time, because `currentMember` remembers its answer for one request.
  vi.resetModules();
  const { currentMember } = await import("./member");
  return currentMember();
}

test("signing in asks for a verified identity, with a nonce and PKCE", async () => {
  browser = new Map();
  const { asked, location } = await signIn({ person: "rina" }, "/my-courses/4");
  expect(location).toBe("/my-courses/4");
  expect(asked.searchParams.get("redirect_uri")).toBe(`${site}/api/auth/callback/google`);
  expect(asked.searchParams.get("scope")!.split(" ").sort()).toEqual(["email", "openid", "profile"]);
  expect(asked.searchParams.get("prompt")).toBe("select_account");
  expect(asked.searchParams.get("nonce")).toBeTruthy();
  expect(asked.searchParams.get("code_challenge_method")).toBe("S256");
  expect([...browser.keys()]).toContain("patria-4999.session_token");
});

test("neither the IP address, the browser nor any token of Google is stored", async () => {
  const [session] = await database.select().from(sessions);
  expect(session).toMatchObject({ ipAddress: null, userAgent: null });
  const [account] = await database.select().from(accounts);
  expect(account).toMatchObject({ accountId: "practice-rina", accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null, password: null });
  expect(await database.select().from(verifications)).toEqual([]);
  // 30 days from signing in.
  expect(session!.expiresAt.getTime() - session!.createdAt.getTime()).toBeCloseTo(30 * 86_400_000, -4);
});

test("the site knows the member by name and picture, never by email", async () => {
  const member = await who();
  expect(member).toEqual({ id: expect.any(String), name: "Rina", image: `${issuer}/picture/R`, role: "student", isAdmin: false });
});

test("everyone starts as a student. A role that changes counts from the next request on, and signing in again keeps it", async () => {
  const rina = (await who())!;
  const give = (role: "student" | "mentor") => database.update(members).set({ role }).where(eq(members.id, rina.id));
  await give("mentor");
  expect(await who()).toMatchObject({ id: rina.id, role: "mentor" });
  browser = new Map();
  await signIn({ person: "rina" });
  expect(await who()).toMatchObject({ id: rina.id, role: "mentor" });
  await give("student");
  expect(await who()).toMatchObject({ id: rina.id, role: "student" });
});

test("a changed name and picture are followed, also on the member's courses", async () => {
  const rina = (await who())!;
  const [topic] = await database.select().from(topics).limit(1);
  const course = { level: "Beginner" as const, topicId: topic!.id };
  await database.insert(courses).values([
    { ...course, title: "Hers", authorName: "Rina", authorId: rina.id, updatedAt: new Date(0) },
    { ...course, title: "Nobody's", authorName: "Rina" },
  ]);

  browser = new Map();
  await signIn({ person: "other", name: "Kartika Dewi", as: "Rina" });
  expect(await who()).toMatchObject({ id: rina.id, name: "Kartika Dewi", image: `${issuer}/picture/K` });
  const names = await database.select({ title: courses.title, author: courses.authorName, updatedAt: courses.updatedAt }).from(courses);
  expect(names).toContainEqual({ title: "Hers", author: "Kartika Dewi", updatedAt: new Date(0) });
  expect(names).toContainEqual(expect.objectContaining({ title: "Nobody's", author: "Rina" }));
  expect(await database.select().from(members)).toHaveLength(1);
});

test("an admin is who ADMIN_EMAILS names, whatever the letters' case", async () => {
  browser = new Map();
  await signIn({ person: "sari" });
  expect(await who()).toMatchObject({ name: "Admin Sari", isAdmin: true, role: "student" });
});

test("an unverified email doesn't get in, and leaves no row", async () => {
  browser = new Map();
  const before = await database.select().from(members);
  const { location } = await signIn({ person: "tono" }, "/my-courses");
  // The library adds `error_description`, which the page never shows.
  expect(location).toMatch(/^\/sign-in\?next=%2Fmy-courses&error=email_not_verified(&|$)/);
  expect(await database.select().from(members)).toEqual(before);
  expect(await who()).toBeUndefined();
});

test("another Google account with a known email doesn't get into that member's courses", async () => {
  // Rina's row, as if Google now knows this address under another id.
  await database.update(accounts).set({ accountId: "someone-before" }).where(eq(accounts.accountId, "practice-rina"));
  browser = new Map();
  const { location } = await signIn({ person: "rina" }, "/");
  expect(location).toMatch(/^\/sign-in\?error=account_not_linked(&|$)/);
  expect(await who()).toBeUndefined();
  await database.update(accounts).set({ accountId: "practice-rina" }).where(eq(accounts.accountId, "someone-before"));
});

test("cancelling comes back with the reason", async () => {
  browser = new Map();
  const { location } = await signIn({ person: "cancel" });
  expect(location).toMatch(/^\/sign-in\?next=%2Fmy-courses&error=access_denied/);
});

test("an account without a name is Member, never a part of the email", async () => {
  browser = new Map();
  await signIn({ person: "other", name: "   " });
  expect(await who()).toMatchObject({ name: "Member" });
});

test("a visitor without a cookie costs no query", async () => {
  browser = new Map();
  const shared = globalThis as { patriaDb?: unknown };
  const real = shared.patriaDb;
  shared.patriaDb = new Proxy({}, { get: () => expect.unreachable("the database was asked") });
  expect(await who()).toBeUndefined();
  shared.patriaDb = real;
});

test("signing out ends the session in the database", async () => {
  browser = new Map();
  await signIn({ person: "dimas" });
  const stolen = new Map(browser);
  const { sessionAuth } = await import("./auth");
  keep(await sessionAuth().api.signOut({ headers: new Headers({ cookie: cookie() }), asResponse: true }));
  expect(await who()).toBeUndefined();
  browser = stolen;
  expect(await who()).toBeUndefined();
});

test("signing out that didn't work leaves the member signed in, so they can try again", async () => {
  browser = new Map();
  await signIn({ person: "dimas" });
  const { signOut } = await import("../app/sign-in/actions");
  const { sessionAuth } = await import("./auth");
  // This is what clears the cookie.
  const clears = vi.spyOn(sessionAuth().api, "signOut");
  await database.execute("create function no() returns trigger language plpgsql as 'begin raise exception ''not now''; end'; ");
  await database.execute("create trigger no before delete on sessions for each row execute function no()");
  await expect(signOut()).rejects.toThrow();
  expect(clears).not.toHaveBeenCalled();
  expect(await who()).toBeDefined();
  await database.execute("drop trigger no on sessions");
  await signOut();
  expect(clears).toHaveBeenCalledOnce();
  clears.mockRestore();
  expect(await who()).toBeUndefined();
});

test("Better Auth's own errors reach the log without the session's secret", async () => {
  browser = new Map();
  await signIn({ person: "dimas" });
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  await database.execute("alter table sessions rename to away");
  await who().catch(() => {});
  const { sessionAuth } = await import("./auth");
  await sessionAuth().api.signOut({ headers: new Headers({ cookie: cookie() }), asResponse: true });
  await database.execute("alter table away rename to sessions");
  const [{ token } = { token: "" }] = await database.select({ token: sessions.token }).from(sessions).orderBy(desc(sessions.createdAt)).limit(1);
  const log = JSON.stringify(said.mock.calls);
  said.mockRestore();
  expect(log).toContain("sessions");
  expect(token.length).toBeGreaterThan(20);
  expect(log).not.toContain(token);
});

test("a sign-in server that doesn't answer doesn't hold up anyone who is signed in", async () => {
  browser = new Map();
  await signIn({ person: "dimas" });
  // Takes the connection and never says a word.
  const silent = createServer(() => {});
  await new Promise<void>((done) => silent.listen(0, "127.0.0.1", done));
  process.env.SIGN_IN_ISSUER = `http://127.0.0.1:${(silent.address() as AddressInfo).port}`;
  const started = Date.now();
  expect(await who()).toMatchObject({ name: "Dimas" });
  const { canReachSignIn } = await import("./auth");
  expect(Date.now() - started).toBeLessThan(2_000);
  expect(await canReachSignIn(300)).toBe(false);
  process.env.SIGN_IN_ISSUER = "http://127.0.0.1:1";
  vi.resetModules();
  expect(await (await import("./auth")).canReachSignIn()).toBe(false);
  silent.closeAllConnections();
  silent.close();
});

test("only the callback under /api/auth is open", async () => {
  process.env.SIGN_IN_ISSUER = issuer;
  vi.resetModules();
  const route = await import("../app/api/auth/[...all]/route");
  const at = (path: string) => new Request(site + path, { method: "POST", headers: { cookie: cookie(), origin: site } });
  for (const path of ["/api/auth/update-user", "/api/auth/link-social", "/api/auth/list-sessions", "/api/auth/get-session", "/api/auth/sign-in/social"]) {
    for (const method of [route.GET, route.POST, route.HEAD, route.PUT, route.PATCH, route.DELETE, route.OPTIONS]) {
      expect((await method(at(path))).status).toBe(404);
    }
  }
  // Coming back without having started: to the sign-in page, not to the library's own error page.
  const stray = await route.GET(new Request(`${site}/api/auth/callback/google?code=x&state=y`));
  expect(stray.headers.get("location")).toMatch(new RegExp(`^${site}/sign-in\\?error=state_(mismatch|not_found)`));
});
