/** Who is asking. The email never leaves this file. */
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { signInPath } from "../address";
import { cookiePrefix, sessionAuth } from "./auth";
import { isMentor, type Member } from "./permissions";
import { settings } from "./settings";

const admins = () => settings().ADMIN_EMAILS.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);

/** The member who is signed in, or undefined. Asked once per request, and a visitor without a cookie costs no query. */
export const currentMember = cache(async (): Promise<Member | undefined> => {
  const jar = await cookies();
  // On https the name also starts with "__Secure-".
  const cookie = `${cookiePrefix()}.session_token`;
  if (!jar.getAll().some(({ name }) => name.endsWith(cookie))) return undefined;
  const found = await sessionAuth().api.getSession({ headers: await headers() });
  if (!found) return undefined;
  const { id, name, image, role, email, emailVerified } = found.user;
  return { id, name, image: image ?? null, role: role === "mentor" ? "mentor" : "student", isAdmin: emailVerified && admins().includes(email.toLowerCase()) };
});

/** For a page only members may open. Others sign in first, and then come to `next`. */
export async function memberOrSignIn(next: string): Promise<Member> {
  return (await currentMember()) ?? redirect(signInPath(next));
}

/** For a page only mentors may open. Another member gets status 403, and `my-courses/forbidden.tsx` says why. */
export async function mentorOrRefused(next: string): Promise<Member> {
  const member = await memberOrSignIn(next);
  if (!isMentor(member)) forbidden();
  return member;
}
