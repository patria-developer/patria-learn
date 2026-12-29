import { idFrom } from "../../../../../../address";
import { answer } from "../../../../../../server/api";
import { finishLesson, unfinishLesson } from "../../../../../../server/learning";
import type { Member } from "../../../../../../server/permissions";

type Props = { params: Promise<{ lesson: string }> };

const about = (work: (member: Member, lesson: number) => ReturnType<typeof finishLesson>) => (request: Request, { params }: Props) =>
  answer(request, async (member) => {
    const lesson = idFrom((await params).lesson);
    return lesson === undefined ? { ok: false, why: "gone" } : work(member, lesson);
  });

/** Marks a lesson of a published course as finished, for the member who asks. */
export const PUT = about(finishLesson);
/** Takes that mark away. */
export const DELETE = about(unfinishLesson);
