/** Asking to become a mentor. A member reads and sends only their own. Answering is the admin's: `server/admin.ts`. */
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { limits } from "../limits";
import { cleanLine, cleanText } from "../text";
import { webAddress } from "../web-address";
import { db } from "./db";
import { members, mentorApplications } from "./db/schema";
import { applicantOnly, NotAllowed, type Member } from "./permissions";

/** Why nothing was sent. `pending`: another one still waits for an answer. */
export type ApplicationRefusal = "invalid" | "pending";

const line = (most: number) => z.string().transform(cleanLine).pipe(z.string().min(1).max(most));
const application = z.object({
  headline: line(limits.headline),
  bio: z.string().transform(cleanText).pipe(z.string().min(1).max(limits.bio)),
  expertise: line(limits.expertise),
  /** Nothing, or an address on the web. Without "https://" in front it gets that. */
  portfolioUrl: z
    .string()
    .default("")
    .transform((typed, context) => {
      if (!cleanLine(typed)) return "";
      const address = webAddress(typed);
      if (address === undefined || address.length > limits.link) context.addIssue({ code: "custom", message: "Not an address on the web" });
      return address ?? "";
    }),
});
export type ApplicationInput = z.input<typeof application>;

/**
 * Sends an application. The same one again, such as after a second press or an answer that got lost, changes nothing and
 * is fine. A different one while the first still waits is refused, or the member would think it replaced it.
 */
export async function apply(member: Member, input: unknown): Promise<{ ok: true } | { ok: false; why: ApplicationRefusal }> {
  applicantOnly(member);
  const { success, data } = application.safeParse(input);
  if (!success) return { ok: false, why: "invalid" };
  return db().transaction(async (tx) => {
    // An admin may be making them a mentor right now. Then this waits, and sees it.
    const [now] = await tx.select({ role: members.role }).from(members).where(eq(members.id, member.id)).for("share");
    if (now?.role !== "student") throw new NotAllowed();
    const sent = await tx.insert(mentorApplications).values({ ...data, memberId: member.id }).onConflictDoNothing().returning({ id: mentorApplications.id });
    if (sent.length) return { ok: true };
    const waiting = await newest(tx, member);
    const same = waiting?.status === "pending" && (Object.keys(data) as (keyof typeof data)[]).every((name) => waiting[name] === data[name]);
    return same ? { ok: true } : { ok: false, why: "pending" };
  });
}

/** What this member sent last, with the answer when there is one. Not who gave it. */
export const myApplication = (member: Member) => newest(db(), member);

async function newest(from: Pick<ReturnType<typeof db>, "select">, member: Member) {
  const [found] = await from
    .select({
      headline: mentorApplications.headline,
      bio: mentorApplications.bio,
      expertise: mentorApplications.expertise,
      portfolioUrl: mentorApplications.portfolioUrl,
      status: mentorApplications.status,
      note: mentorApplications.reviewNote,
      sentAt: mentorApplications.createdAt,
      answeredAt: mentorApplications.reviewedAt,
    })
    .from(mentorApplications)
    .where(eq(mentorApplications.memberId, member.id))
    .orderBy(desc(mentorApplications.id))
    .limit(1);
  return found;
}
export type MyApplication = NonNullable<Awaited<ReturnType<typeof myApplication>>>;
