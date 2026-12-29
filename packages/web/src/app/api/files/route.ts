/** Takes one file for readers to download, as the body of the request. `?name=` says what it is called. */
import { limits } from "../../../limits";
import { fromThisSite } from "../../../server/api";
import { addFile, type FileProblem } from "../../../server/files";
import { currentMember } from "../../../server/member";
import { isMentor } from "../../../server/permissions";
import { readUpTo } from "../../../server/upload-body";
import { whatWentWrong } from "../../../server/what-went-wrong";

type Problem = FileProblem | "signed-out" | "not-mentor" | "failed";
const statuses: Record<Problem, number> = {
  "signed-out": 401,
  "not-mentor": 403,
  empty: 400,
  "too-big": 413,
  "not-allowed": 415,
  "not-pdf": 415,
  "not-docx": 415,
  macros: 415,
  "not-text": 415,
  "no-space": 409,
  failed: 500,
};
const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const refuse = (problem: Problem, status = statuses[problem]) => answer({ problem }, status);

/** A file is in memory from its first byte until the storage has it, so there can't be any number of them: four of the largest are 80 MB. */
export const mostHeld = 4;
/** Of those, so one member can't keep everyone else waiting. */
export const mostHeldEach = 2;
/** The member of each file that is held. */
const held: string[] = [];

export async function POST(request: Request) {
  try {
    if (!fromThisSite(request)) return refuse("failed", 403);
    const member = await currentMember();
    if (!member) return refuse("signed-out");
    // Before the body is read, so it takes no memory.
    if (!isMentor(member)) return refuse("not-mentor");
    if (Number(request.headers.get("content-length")) > limits.fileBytes) return refuse("too-big");
    if (held.length >= mostHeld || held.filter((id) => id === member.id).length >= mostHeldEach) return refuse("failed", 503);
    held.push(member.id);
    try {
      const bytes = await readUpTo(request, limits.fileBytes);
      if (!bytes) return refuse("too-big");
      const added = await addFile(member, new URL(request.url).searchParams.get("name") ?? "", bytes);
      return "problem" in added ? refuse(added.problem) : answer(added);
    } finally {
      held.splice(held.indexOf(member.id), 1);
    }
  } catch (error) {
    console.error("An upload failed:", whatWentWrong(error));
    return refuse("failed");
  }
}
