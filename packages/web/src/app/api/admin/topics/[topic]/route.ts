import { renameTopic } from "../../../../../server/admin";
import { answer } from "../../../../../server/api";
import { adminOnly } from "../../../../../server/permissions";
import { numberFrom, topicResult } from "../../shared";

type Props = { params: Promise<{ topic: string }> };

/** Renames a topic: `{ name }`. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member, input) => {
    adminOnly(member);
    const topic = numberFrom((await params).topic);
    return topicResult(topic === undefined ? "gone" : await renameTopic(member, topic, (input as { name?: unknown } | null)?.name));
  });
