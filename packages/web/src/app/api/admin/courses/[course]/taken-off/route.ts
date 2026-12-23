import { allowAgain, takeOff } from "../../../../../../server/admin";
import { answer } from "../../../../../../server/api";
import { adminOnly } from "../../../../../../server/permissions";
import { numberFrom } from "../../../shared";

type Props = { params: Promise<{ course: string }> };

/** Unpublishes someone's course. Its author can't publish it again until an admin allows it. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member) => {
    adminOnly(member);
    const course = numberFrom((await params).course);
    if (course === undefined) return { ok: false, why: "gone" };
    // Its author or another admin may have been quicker.
    return (await takeOff(member, course)) ? { ok: true } : { ok: false, why: "changed" };
  });

/** Lets its author publish it again. */
export const DELETE = (request: Request, { params }: Props) =>
  answer(request, async (member) => {
    adminOnly(member);
    const course = numberFrom((await params).course);
    return course !== undefined && (await allowAgain(member, course)) ? { ok: true } : { ok: false, why: "gone" };
  });
