/**
 * Sign-in, through Better Auth. Only this file and `member.ts` use the library. docs/decisions/010-practice-sign-in.md
 *
 * There are two instances with the same options. Signing in needs the sign-in server's addresses, and the plugin that
 * asks for them waits without a time limit. Reading a session and signing out must never wait for Google, so their
 * instance has no plugin.
 *
 * Not stored: IP address, browser and Google's tokens. The database hooks blank them.
 */
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { and, eq, ne } from "drizzle-orm";
import { signInPath } from "../address";
import { cleanLine } from "../text";
import { db } from "./db";
import { accounts, courses, members, sessions, verifications } from "./db/schema";
import { settings } from "./settings";
import { whatWentWrong } from "./what-went-wrong";

const days30 = 30 * 24 * 60 * 60;
const noTokens = { accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null };

/** A Google account without a name is "Member". Never a part of its email. */
const displayName = (name: unknown) => [...cleanLine(typeof name === "string" ? name : "")].slice(0, 120).join("").trim() || "Member";

/** Cookies ignore ports, so the port is in their name, or two copies of the site on one PC sign each other out. */
export function cookiePrefix() {
  const { port, protocol } = new URL(settings().SITE_ADDRESS);
  return `patria-${port || (protocol === "https:" ? 443 : 80)}`;
}

function create(plugins: BetterAuthPlugin[]) {
  const { SITE_ADDRESS, AUTH_SECRET } = settings();
  return betterAuth({
    baseURL: SITE_ADDRESS,
    secret: AUTH_SECRET,
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: { user: members, session: sessions, account: accounts, verification: verifications },
      transaction: true,
    }),
    user: {
      // Read with every session. Signing in can't set it: the database starts it, and only an admin changes it.
      additionalFields: { role: { type: "string", required: false, input: false } },
      // Runs before a row is made, and again at every later sign-in.
      validateUserInfo: ({ user }) => (user.emailVerified === true ? undefined : { error: "email_not_verified" }),
    },
    // The 30 days count from signing in.
    session: { expiresIn: days30, disableSessionRefresh: true, fields: { userId: "memberId" } },
    account: {
      fields: { userId: "memberId" },
      updateAccountOnSignIn: false,
      // Another Google account with a known email doesn't get into that member's courses.
      accountLinking: { disableImplicitLinking: true },
    },
    databaseHooks: {
      session: { create: { before: async () => ({ data: { ipAddress: null, userAgent: null } }) } },
      account: {
        create: { before: async () => ({ data: noTokens }) },
        update: { before: async () => ({ data: noTokens }) },
      },
      user: {
        update: {
          // Readers and search use the copy of the name that each course holds.
          after: async ({ id, name }) => {
            await db().update(courses).set({ authorName: name }).where(and(eq(courses.authorId, id), ne(courses.authorName, name)));
          },
        },
      },
    },
    // Behind a proxy everyone is one address, so the built-in limit would stop the 4th sign-in of the whole site in 10 seconds.
    rateLimit: { enabled: false },
    onAPIError: { errorURL: `${SITE_ADDRESS}/sign-in` },
    advanced: { cookiePrefix: cookiePrefix() },
    telemetry: { enabled: false },
    // Its own would write whole errors of the database, with the session's secret or an email address in them.
    logger: { log: (level, message, ...more) => console[level](`Sign-in: ${[message, ...more].map(whatWentWrong).join(" ")}`) },
    // Has to be last, or no cookie is set when a server action calls `auth.api`.
    plugins: [...plugins, nextCookies()],
  });
}

const signInPlugin = () => {
  const { SIGN_IN_ISSUER, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = settings();
  return genericOAuth({
    config: [
      {
        providerId: "google",
        discoveryUrl: discoveryUrl(SIGN_IN_ISSUER),
        clientId: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        requireIdTokenVerification: true,
        scopes: ["openid", "email", "profile"],
        prompt: "select_account",
        // Follows a changed name, picture and email at each sign-in.
        overrideUserInfo: true,
        mapProfileToUser: (profile) => ({
          name: displayName(profile.name),
          image: typeof profile.picture === "string" && /^https?:\/\//.test(profile.picture) ? profile.picture : undefined,
        }),
      },
    ],
  });
};

const discoveryUrl = (issuer: string) => `${issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`;

let forSession: ReturnType<typeof create> | undefined;
let forSignIn: ReturnType<typeof create> | undefined;

/** For reading a session and signing out. Made on first use, so a build without settings works. */
export const sessionAuth = () => (forSession ??= create([]));
/** For signing in. Ask `canReachSignIn` first. */
export const signInAuth = () => (forSignIn ??= create([signInPlugin()]));

/** False until the owner has a key from Google. */
export const signInIsSetUp = () => Boolean(settings().GOOGLE_CLIENT_ID && settings().GOOGLE_CLIENT_SECRET);

/** Whether the sign-in server answers right now, so a visitor isn't sent to a dead page or left waiting. */
export async function canReachSignIn(patience = 5_000) {
  try {
    const answer = await fetch(discoveryUrl(settings().SIGN_IN_ISSUER), { cache: "no-store", signal: AbortSignal.timeout(patience) });
    const found = (await answer.json()) as { authorization_endpoint?: unknown };
    return answer.ok && typeof found.authorization_endpoint === "string";
  } catch {
    return false;
  }
}

/** What starts a sign-in that leads on to `next`, which the caller has made safe. A failed one comes back with `?error=`. */
export const signInRequest = (next: string) => ({ provider: "google", callbackURL: next, errorCallbackURL: signInPath(next) });
