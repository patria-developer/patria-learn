import { hideTopic } from "../../../../../../server/admin";
import { answer } from "../../../../../../server/api";
import { adminOnly } from "../../../../../../server/permissions";
import { numberFrom, topicResult } from "../../../shared";

type Props = { params: Promise<{ topic: string }> };

const set = (request: Request, { params }: Props, hidden: boolean) =>
  answer(request, async (member) => {
    adminOnly(member);
    const topic = numberFrom((await params).topic);
    return topicResult(topic === undefined ? "gone" : await hideTopic(member, topic, hidden));
  });

/** Hides a topic. */
export const PUT = (request: Request, props: Props) => set(request, props, true);

/** Shows it again. */
export const DELETE = (request: Request, props: Props) => set(request, props, false);
