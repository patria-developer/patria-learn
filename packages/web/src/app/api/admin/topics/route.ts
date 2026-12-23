import { addTopic } from "../../../../server/admin";
import { answer } from "../../../../server/api";
import { topicResult } from "../shared";

/** Adds a topic: `{ name }`. */
export const POST = (request: Request) => answer(request, async (member, input) => topicResult(await addTopic(member, (input as { name?: unknown } | null)?.name)));
