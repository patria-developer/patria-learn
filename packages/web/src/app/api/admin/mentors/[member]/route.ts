import { authorFrom } from "../../../../../address";
import { giveRole } from "../../../../../server/admin";
import { answer } from "../../../../../server/api";
import { adminOnly, type Member } from "../../../../../server/permissions";

type Props = { params: Promise<{ member: string }> };

const give = (role: Member["role"]) => (request: Request, { params }: Props) =>
  answer(request, async (admin) => {
    adminOnly(admin);
    const member = authorFrom((await params).member);
    return member !== undefined && (await giveRole(admin, member, role)) ? { ok: true } : { ok: false, why: "gone" };
  });

/** Makes a member a mentor. */
export const PUT = give("mentor");
/** Makes them a student again. */
export const DELETE = give("student");
