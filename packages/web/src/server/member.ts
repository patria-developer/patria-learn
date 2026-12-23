/** Who is asking. The email never leaves this file. */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { signInPath } from "../address";
import { cookiePrefix, sessionAuth } from "./auth";
import type { Member } from "./permissions";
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
  const { id, name, image, email, emailVerified } = found.user;
  return { id, name, image: image ?? null, isAdmin: emailVerified && admins().includes(email.toLowerCase()) };
});

/** For a page only members may open. Others sign in first, and then come to `next`. */
export async function memberOrSignIn(next: string): Promise<Member> {
  return (await currentMember()) ?? redirect(signInPath(next));
}
