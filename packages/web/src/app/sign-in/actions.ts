"use server";

/** Signing in and out. Next checks that a server action comes from a page of the address it is sent to. */
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext, signInPath } from "../../address";
import { canReachSignIn, sessionAuth, signInAuth, signInIsSetUp, signInRequest } from "../../server/auth";
import { db } from "../../server/db";
import { sessions } from "../../server/db/schema";
import { settings } from "../../server/settings";
import { whatWentWrong } from "../../server/what-went-wrong";

export async function signIn(form: FormData) {
  const next = safeNext(form.get("next"));
  const asked = await headers();
  const site = settings().SITE_ADDRESS;
  // Sign-in comes back to SITE_ADDRESS, and only finds its cookie when it started there too.
  if (asked.get("origin") !== new URL(site).origin) redirect(site + signInPath(next));
  if (!signInIsSetUp()) redirect(signInPath(next));
  redirect((await signInAddress(next, asked)) ?? withError(next, "unreachable"));
}

/** Where the browser goes to sign in, or undefined when the sign-in server doesn't answer. */
async function signInAddress(next: string, asked: Headers) {
  if (!(await canReachSignIn())) return undefined;
  try {
    return (await signInAuth().api.signInSocial({ body: signInRequest(next), headers: asked })).url;
  } catch (error) {
    console.error("Sign-in didn't start:", whatWentWrong(error));
    return undefined;
  }
}

const withError = (next: string, error: string) => `${signInPath(next)}${next === "/" ? "?" : "&"}error=${error}`;

/**
 * Deletes the session before Better Auth clears the cookie. Its own way clears the cookie also when the database didn't
 * delete the session, and then whoever has a copy of the cookie could go on with it for 30 days.
 */
export async function signOut() {
  const asked = await headers();
  const found = await sessionAuth().api.getSession({ headers: asked });
  if (found) await db().delete(sessions).where(eq(sessions.id, found.session.id));
  await sessionAuth().api.signOut({ headers: asked });
}
