import { idFrom } from "../../../../../address";
import { answer } from "../../../../../server/api";
import { saveCourse, unsaveCourse } from "../../../../../server/learning";
import type { Member } from "../../../../../server/permissions";

type Props = { params: Promise<{ course: string }> };

const about = (work: (member: Member, course: number) => ReturnType<typeof saveCourse>) => (request: Request, { params }: Props) =>
  answer(request, async (member) => {
    const course = idFrom((await params).course);
    return course === undefined ? { ok: false, why: "gone" } : work(member, course);
  });

/** Saves a published course for the member who asks. */
export const PUT = about(saveCourse);
/** Forgets that they saved it. */
export const DELETE = about(unsaveCourse);
