import { createElement, type ReactNode } from "react";

/** The line that says who wrote a course and how long it is. */
export function courseByline(author?: string, lessonCount?: number): ReactNode {
  const lessons = lessonCount === undefined ? undefined : lessonCount === 1 ? "1 lesson" : `${lessonCount} lessons`;
  if (!author) return lessons;
  // In a bdi, so a name written right to left doesn't pull the count to its other side.
  return [createElement("bdi", { key: "author" }, author), lessons && `, ${lessons}`];
}
