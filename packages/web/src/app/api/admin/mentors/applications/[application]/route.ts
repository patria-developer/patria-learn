import { answerApplication } from "../../../../../../server/admin";
import { answer } from "../../../../../../server/api";
import { adminOnly } from "../../../../../../server/permissions";
import { numberFrom } from "../../../shared";

type Props = { params: Promise<{ application: string }> };

/** Answers an application: `{ answer: "approved" | "declined", note }`. A yes makes its member a mentor. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member, input) => {
    adminOnly(member);
    const application = numberFrom((await params).application);
    return application === undefined ? { ok: false, why: "gone" } : answerApplication(member, application, input);
  });
