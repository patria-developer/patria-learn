"use client";

/**
 * Adds a lesson from the page where another one is written. It saves this lesson first, asks for the course as it is now,
 * and sends the course's outline with the new lesson in it, the same way the course's page does.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { change, type Changed } from "@/change";
import { limits } from "@/limits";
import { newSave } from "@/saving";
import { cleanLine } from "@/text";

export type Course = {
  id: number;
  title: string;
  status: "draft" | "published" | "unpublished";
  takenOff: boolean;
  details: { title: string; description: string; level: string; topicId: number | null; cover: string };
  revision: number;
  outline: { id: number; title: string; lessons: { id: number; title: string; empty: boolean }[] }[];
};

/** Where the new lesson goes: into a chapter, after one of its lessons or else at its end. */
export type Place = { chapter: number; after?: number };

type Why = Extract<Changed<object>, { ok: false }>["why"];
const refused: Partial<Record<Why, string>> = {
  "signed-out": "Not added. You're signed out. Sign in again in a new tab, then try again.",
  "not-allowed": "Not added. You aren't a mentor any more, so nothing can be added here.",
  gone: "Not added. This course isn't there any more, or you're signed in as someone else.",
  changed: "Not added. This course was changed somewhere else, maybe in another tab. Try again.",
  offline: "The site didn't answer. The lesson may have been added: reload the page to see before you try again.",
};

export function useAddLesson(course: Course, save: () => Promise<boolean>, unsavedByButton: () => boolean) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [job, setJob] = useState<Place & { title: string }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  const stop = (words: string) => {
    setProblem(words);
    setBusy(false);
    setJob(undefined);
  };

  async function add(place: Place, wanted: string) {
    const title = cleanLine(wanted);
    if (!title) return setProblem("Give the lesson a title.");
    if (title.length > limits.title) return setProblem(`A lesson's title has at most ${limits.title} letters.`);
    if (course.outline.reduce((sum, chapter) => sum + chapter.lessons.length, 0) >= limits.lessonsPerCourse) {
      return setProblem(`This course has ${limits.lessonsPerCourse} lessons, which is the most a course can have.`);
    }
    if (unsavedByButton()) return setProblem("Press “Save changes” first, then add the lesson.");
    setProblem(undefined);
    setBusy(true);
    if (!(await save())) return stop("Not added. Your changes to this lesson aren't saved yet.");
    // What this page saved may have changed the course, so the page asks for it again before it sends the outline.
    setJob({ ...place, title });
    startTransition(() => router.refresh());
  }

  useEffect(() => {
    if (!job || refreshing) return;
    setJob(undefined);
    const chapter = course.outline.findIndex((each) => each.id === job.chapter);
    if (chapter < 0) return stop("Not added. This chapter isn't there any more.");
    const lessons: { id?: number; title: string }[] = course.outline[chapter]!.lessons.map(({ id, title }) => ({ id, title }));
    const after = lessons.findIndex((each) => each.id === job.after);
    const at = after < 0 ? lessons.length : after + 1;
    lessons.splice(at, 0, { title: job.title });
    const outline = course.outline.map((each, index) => ({ id: each.id, title: each.title, lessons: index === chapter ? lessons : each.lessons.map(({ id, title }) => ({ id, title })) }));
    void change<{ outline: { lessons: { id: number }[] }[] }>("PUT", `/api/my-courses/${course.id}`, { details: course.details, outline, revision: course.revision, save: newSave(), by: "hand" }).then((answer) => {
      if (answer.ok) return router.push(`/my-courses/${course.id}/${answer.outline[chapter]!.lessons[at]!.id}`);
      stop(refused[answer.why] ?? "Not added. Something went wrong. Try again.");
      startTransition(() => router.refresh());
    });
  }, [job, refreshing]); // eslint-disable-line react-hooks/exhaustive-deps

  return { add, busy, problem, clear: () => setProblem(undefined) };
}
