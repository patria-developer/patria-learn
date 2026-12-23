import { asc, eq } from "drizzle-orm";
import { db } from "./db";
import { topics } from "./db/schema";

/** The topics people can pick from, in the admin's order. */
export const listTopics = () =>
  db().select({ id: topics.id, name: topics.name }).from(topics).where(eq(topics.hidden, false)).orderBy(asc(topics.position), asc(topics.name));
