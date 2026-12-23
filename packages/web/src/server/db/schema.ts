import { boolean, integer, pgTable, text } from "drizzle-orm/pg-core";

/** What courses can be about. An admin edits this list, so nothing in the code may depend on a certain topic. */
export const topics = pgTable("topics", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull().unique(),
  /** Lowest first. */
  position: integer().notNull(),
  /** Hidden topics can't be picked for a new course and don't show in the filter. */
  hidden: boolean().notNull().default(false),
});
