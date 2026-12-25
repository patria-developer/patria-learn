import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { topics } from "@/server/db/schema";
import { listTopics } from "@/server/topics";

/** The topics to pick from: the shown ones, and the course's own when an admin has hidden it since. */
export async function topicOptions(own: number | null) {
  const shown = await listTopics();
  if (own === null || shown.some((topic) => topic.id === own)) return shown;
  return [...shown, ...(await db().select({ id: topics.id, name: topics.name }).from(topics).where(eq(topics.id, own)))];
}
