/** Takes one picture, as the body of the request. */
import { limits } from "../../../limits";
import { fromThisSite } from "../../../server/api";
import { addImage, type ImageProblem } from "../../../server/images";
import { currentMember } from "../../../server/member";
import { whatWentWrong } from "../../../server/what-went-wrong";

type Problem = ImageProblem | "signed-out" | "failed";
const statuses: Record<Problem, number> = { "signed-out": 401, "too-big": 413, "not-a-picture": 415, "no-space": 409, failed: 500 };
const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const refuse = (problem: Problem, status = statuses[problem]) => answer({ problem }, status);

/**
 * Pictures waiting their turn are in memory, so there can't be any number of them. The slowest takes some seconds,
 * and nginx waits 60 for an answer.
 */
export const mostHeld = 8;
/** Of those, so one member can't keep everyone else waiting. */
export const mostHeldEach = 2;
/** The member of each picture that is held. */
const held: string[] = [];

/** The body, or undefined once it's longer than `most`. Counts what arrives: the length a request claims can be wrong. */
async function readUpTo(request: Request, most: number) {
  const parts: Uint8Array[] = [];
  let length = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      length += part.value.byteLength;
      if (length > most) {
        await reader.cancel();
        return undefined;
      }
      parts.push(part.value);
    }
  }
  return Buffer.concat(parts, length);
}

export async function POST(request: Request) {
  try {
    if (!fromThisSite(request)) return refuse("failed", 403);
    const member = await currentMember();
    if (!member) return refuse("signed-out");
    if (Number(request.headers.get("content-length")) > limits.imageBytes) return refuse("too-big");
    if (held.length >= mostHeld || held.filter((id) => id === member.id).length >= mostHeldEach) return refuse("failed", 503);
    held.push(member.id);
    try {
      const bytes = await readUpTo(request, limits.imageBytes);
      if (!bytes) return refuse("too-big");
      const added = await addImage(member, bytes);
      return "problem" in added ? refuse(added.problem) : answer(added);
    } finally {
      held.splice(held.indexOf(member.id), 1);
    }
  } catch (error) {
    console.error("An upload failed:", whatWentWrong(error));
    return refuse("failed");
  }
}
