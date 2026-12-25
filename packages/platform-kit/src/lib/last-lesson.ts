/** The last lesson a reader opened, kept in their own browser and nowhere else. */
export type LastLesson = { course: number; lesson: number; at: number; of: number; title: string; courseTitle: string; href: string };

const key = "last-lesson";

/** Undefined on the server, in a browser that keeps nothing, and when nothing or something broken is kept. */
export function readLastLesson(): LastLesson | undefined {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(key) ?? "null") as Partial<LastLesson> | null;
    if (!kept || typeof kept.course !== "number" || typeof kept.lesson !== "number" || typeof kept.at !== "number" || typeof kept.of !== "number" || typeof kept.href !== "string" || !kept.href.startsWith("/") || kept.href.startsWith("//")) return undefined;
    return { course: kept.course, lesson: kept.lesson, at: kept.at, of: kept.of, title: String(kept.title ?? ""), courseTitle: String(kept.courseTitle ?? ""), href: kept.href };
  } catch {
    return undefined;
  }
}

export function writeLastLesson(last: LastLesson) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(last));
  } catch {
    // A browser that keeps nothing: the catalog then offers "Start reading".
  }
}
