import { answer } from "@/server/api";
import { saveLesson } from "@/server/writing";

type Props = { params: Promise<{ course: string; lesson: string }> };

/** Saves a lesson's title and text. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member, input) => {
    const { course, lesson } = await params;
    return saveLesson(member, Number(course), Number(lesson), input as Parameters<typeof saveLesson>[3]);
  });
