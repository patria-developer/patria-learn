import { idFrom } from "../../../../../../address";
import { answer } from "../../../../../../server/api";
import { bookmarkLesson, unbookmarkLesson } from "../../../../../../server/learning";
import type { Member } from "../../../../../../server/permissions";

type Props = { params: Promise<{ lesson: string }> };

const about = (work: (member: Member, lesson: number) => ReturnType<typeof bookmarkLesson>) => (request: Request, { params }: Props) =>
  answer(request, async (member) => {
    const lesson = idFrom((await params).lesson);
    return lesson === undefined ? { ok: false, why: "gone" } : work(member, lesson);
  });

/** Bookmarks a lesson of a published course, for the member who asks. */
export const PUT = about(bookmarkLesson);
/** Takes that bookmark away. */
export const DELETE = about(unbookmarkLesson);
