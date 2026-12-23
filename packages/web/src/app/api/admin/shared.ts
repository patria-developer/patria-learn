/** What the admin's addresses have in common. */
import type { TopicAnswer } from "../../../server/admin";

/** The number in an address, or undefined when it can't be one in the database. */
export function numberFrom(part: string): number | undefined {
  const number = /^[1-9]\d{0,9}$/.test(part) ? Number(part) : NaN;
  return number <= 2_147_483_647 ? number : undefined;
}

export const topicResult = (answered: TopicAnswer) => (answered === "done" ? { ok: true as const } : { ok: false as const, why: answered });
