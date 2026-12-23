/** Removes the sign-ins that are over. Better Auth only does that for someone who comes back with an old cookie. */
import { lt } from "drizzle-orm";
import { db } from "./db";
import { sessions, verifications } from "./db/schema";

export async function removeEndedSignIns() {
  const now = new Date();
  const ended = await db().delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id });
  // One for each press of the button, also when nobody signed in.
  await db().delete(verifications).where(lt(verifications.expiresAt, now));
  return ended.length;
}
