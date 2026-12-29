import { idFrom } from "../../../../../../address";
import { answer } from "../../../../../../server/api";
import { saveNote } from "../../../../../../server/learning";

type Props = { params: Promise<{ lesson: string }> };

/** Saves what the member who asks wrote under a lesson of a published course. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member, input) => {
    const lesson = idFrom((await params).lesson);
    return lesson === undefined ? { ok: false, why: "gone" } : saveNote(member, lesson, input);
  });
