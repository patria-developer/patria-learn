/** What every address that changes something has in common: who is asking, from which site, and the answer. */
import { currentMember } from "./member";
import type { Member } from "./permissions";
import { NotAllowed } from "./permissions";
import { settings } from "./settings";
import { whatWentWrong } from "./what-went-wrong";
import type { TopicAnswer } from "./admin";
import type { ApplicationRefusal } from "./applications";
import type { Refusal } from "./writing";

/** Larger than any form can send: a lesson is at most `limits.lessonBytes`. */
const largest = 600_000;

export type Reason = Refusal | ApplicationRefusal | Exclude<TopicAnswer, "done"> | "signed-out" | "not-allowed" | "other-site" | "failed";
const statuses: Record<Reason, number> = {
  "signed-out": 401,
  "not-allowed": 403,
  "other-site": 403,
  gone: 404,
  changed: 409,
  published: 409,
  "nothing-to-read": 409,
  "taken-off": 409,
  "too-many": 409,
  pending: 409,
  invalid: 422,
  "too-long": 422,
  "no-name": 422,
  taken: 409,
  "last-one": 409,
  failed: 500,
};
export const refuse = (why: Reason) => Response.json({ ok: false, why }, { status: statuses[why], headers: { "Cache-Control": "no-store" } });

/** Only this site's own pages may change something. A browser always says which site a change comes from. */
export const fromThisSite = (request: Request) => request.headers.get("origin") === new URL(settings().SITE_ADDRESS).origin;

/** Runs one change for the member who asks, and turns what comes back into an answer. */
export async function answer(request: Request, work: (member: Member, input: unknown) => Promise<{ ok: true } | { ok: false; why: Reason }>) {
  try {
    if (!fromThisSite(request)) return refuse("other-site");
    const member = await currentMember();
    if (!member) return refuse("signed-out");
    const text = await request.text();
    if (text.length > largest) return refuse("too-long");
    let input: unknown;
    try {
      input = text ? JSON.parse(text) : undefined;
    } catch {
      return refuse("invalid");
    }
    const result = await work(member, input);
    return result.ok ? Response.json(result, { headers: { "Cache-Control": "no-store" } }) : refuse(result.why);
  } catch (error) {
    if (error instanceof NotAllowed) return refuse("not-allowed");
    console.error("A change failed:", whatWentWrong(error));
    return refuse("failed");
  }
}
