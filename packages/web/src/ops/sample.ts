import { and, eq } from "drizzle-orm";
import { db } from "../server/db";
import { chapters, courses, lessons } from "../server/db/schema";
import { listTopics } from "../server/topics";
import { introToGit } from "./intro-to-git";

/** Adds "Intro to Git", published, unless this author already has a course with that title. */
export async function addIntroToGit(): Promise<string> {
  const { chapters: parts, topic: wanted, author, ...course } = introToGit;
  const name = `"${course.title}" by ${author}`;
  const [there] = await db().select({ id: courses.id }).from(courses).where(and(eq(courses.title, course.title), eq(courses.authorName, author)));
  if (there) return `Nothing was added: ${name} is already there.`;

  // An admin may have renamed or hidden topics. A new course only goes in a shown one.
  const shown = await listTopics();
  const topic = shown.find((one) => one.name === wanted) ?? shown.find((one) => one.name === "Other") ?? shown[0];
  if (!topic) throw new Error(`Nothing was added: ${name} needs a topic, and no topic is shown. Add or show one, then run this again.`);

  await db().transaction(async (tx) => {
    const [added] = await tx
      .insert(courses)
      .values({ ...course, authorName: author, topicId: topic.id, status: "published", publishedAt: new Date() })
      .returning({ id: courses.id });
    for (const [position, part] of parts.entries()) {
      const [chapter] = await tx.insert(chapters).values({ courseId: added!.id, title: part.title, position }).returning({ id: chapters.id });
      await tx.insert(lessons).values(part.lessons.map((lesson, position) => ({ ...lesson, chapterId: chapter!.id, position })));
    }
  });
  return `Added ${name}, published in the topic ${topic.name}.`;
}
