/**
 * Mentors' pages. Everything here that is for everyone starts from `isShown`, so none of it returns a page that an admin
 * suspended, or one of somebody who isn't a mentor any more. Changing a page is only for the mentor themselves.
 */
import { and, asc, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { authorFrom } from "../address";
import { limits, sessionLengths } from "../limits";
import { cleanLine, cleanText } from "../text";
import { knownZone } from "../time-zone";
import { webAddress } from "../web-address";
import { db } from "./db";
import { members, mentorProfiles, mentorTopics, topics } from "./db/schema";
import { mentorOnly, type Member } from "./permissions";
import { saving, type Refusal } from "./writing";

const isShown = and(eq(members.role, "mentor"), isNull(mentorProfiles.suspendedAt));

/** A mentor's page, for everyone, or undefined. Their link to the call and their note for students aren't in it. */
export const publicMentor = cache(async (id: string) => {
  const [found] = await db()
    .select({
      id: members.id,
      name: members.name,
      headline: mentorProfiles.headline,
      bio: mentorProfiles.bio,
      languages: mentorProfiles.languages,
      timeZone: mentorProfiles.timeZone,
      open: mentorProfiles.open,
    })
    .from(mentorProfiles)
    .innerJoin(members, eq(members.id, mentorProfiles.memberId))
    .where(and(isShown, eq(members.id, authorFrom(id) ?? "")));
  return found && { ...found, topics: await topicsOf(id) };
});

/** Whether everyone can open this member's page as a mentor. */
export async function hasMentorPage(memberId: string) {
  const found = await db().select({ id: members.id }).from(mentorProfiles).innerJoin(members, eq(members.id, mentorProfiles.memberId)).where(and(isShown, eq(members.id, memberId)));
  return found.length > 0;
}

/** Also the ones an admin hid later: they are still true. */
const topicsOf = (mentorId: string) =>
  db()
    .select({ id: topics.id, name: topics.name })
    .from(mentorTopics)
    .innerJoin(topics, eq(topics.id, mentorTopics.topicId))
    .where(eq(mentorTopics.mentorId, mentorId))
    .orderBy(asc(topics.position), asc(topics.name));

/** Everything a mentor wrote on their own page, or undefined before they saved it the first time. */
export async function myMentorPage(member: Member) {
  mentorOnly(member);
  const [found] = await db()
    .select({
      headline: mentorProfiles.headline,
      bio: mentorProfiles.bio,
      languages: mentorProfiles.languages,
      timeZone: mentorProfiles.timeZone,
      sessionMinutes: mentorProfiles.sessionMinutes,
      meetingUrl: mentorProfiles.meetingUrl,
      bookingNote: mentorProfiles.bookingNote,
      open: mentorProfiles.open,
      suspendedAt: mentorProfiles.suspendedAt,
      revision: mentorProfiles.revision,
    })
    .from(mentorProfiles)
    .where(eq(mentorProfiles.memberId, member.id));
  if (!found) return undefined;
  const { suspendedAt, ...page } = found;
  return { ...page, suspended: suspendedAt !== null, topics: await topicsOf(member.id) };
}
export type MyMentorPage = NonNullable<Awaited<ReturnType<typeof myMentorPage>>>;

const line = (most: number) => z.string().transform(cleanLine).pipe(z.string().min(1).max(most));
/** Each one once, whatever its capitals. */
const once = (all: string[]) => all.filter((one, at) => all.findIndex((other) => other.toLowerCase() === one.toLowerCase()) === at);
const page = saving.extend({
  headline: line(limits.headline),
  bio: z.string().transform(cleanText).pipe(z.string().min(1).max(limits.bio)),
  languages: z
    .array(z.string())
    .transform((typed) => once(typed.map(cleanLine).filter(Boolean)))
    .pipe(z.array(z.string().max(limits.language)).min(1).max(limits.languages)),
  topics: z
    .array(z.int().positive().max(2_147_483_647))
    .transform((picked) => [...new Set(picked)])
    .pipe(z.array(z.number()).max(limits.topicsOfMentor)),
  timeZone: z.string().transform(knownZone).pipe(z.string()),
  sessionMinutes: z.literal(sessionLengths),
  /** Nothing, or an address on the web. Without "https://" in front it gets that. */
  meetingUrl: z
    .string()
    .transform((typed) => (cleanLine(typed) ? webAddress(typed) : ""))
    .pipe(z.string().max(limits.link)),
  bookingNote: z.string().transform(cleanText).pipe(z.string().max(limits.bookingNote)),
  open: z.boolean(),
});

/**
 * Saves a mentor's own page, and makes it the first time. By the rules of `saving.ts`: "changed" when it was saved from
 * somewhere else since. A topic they pick has to be on the list; one that an admin hid later can stay.
 */
export async function saveMentorPage(member: Member, input: unknown): Promise<{ ok: true; revision: number } | { ok: false; why: Refusal }> {
  mentorOnly(member);
  const { success, data } = page.safeParse(input);
  if (!success) return { ok: false, why: "invalid" };
  const { revision, save, by: _, topics: picked, ...written } = data;
  return db().transaction(async (tx) => {
    // One after the other, also the first two: then there is no page yet to hold on to.
    await tx.select({ id: members.id }).from(members).where(eq(members.id, member.id)).for("no key update");
    const [now] = await tx.select({ revision: mentorProfiles.revision, lastSave: mentorProfiles.lastSave }).from(mentorProfiles).where(eq(mentorProfiles.memberId, member.id));
    // Saved before, and only the answer got lost.
    if (now?.lastSave === save) return { ok: true, revision: revision + 1 };
    if ((now?.revision ?? 0) !== revision) return { ok: false, why: "changed" };

    const before = (await tx.select({ id: mentorTopics.topicId }).from(mentorTopics).where(eq(mentorTopics.mentorId, member.id))).map(({ id }) => id);
    const added = picked.filter((id) => !before.includes(id));
    if (added.length && (await tx.$count(topics, and(inArray(topics.id, added), eq(topics.hidden, false)))) !== added.length) return { ok: false, why: "invalid" };

    const values = { ...written, revision: revision + 1, lastSave: save, updatedAt: new Date() };
    await tx.insert(mentorProfiles).values({ memberId: member.id, ...values }).onConflictDoUpdate({ target: mentorProfiles.memberId, set: values });
    await tx.delete(mentorTopics).where(and(eq(mentorTopics.mentorId, member.id), picked.length ? notInArray(mentorTopics.topicId, picked) : undefined));
    if (added.length) await tx.insert(mentorTopics).values(added.map((topicId) => ({ mentorId: member.id, topicId })));
    return { ok: true, revision: revision + 1 };
  });
}
