import { answer } from "@/server/api";
import { saveCover } from "@/server/writing";

type Props = { params: Promise<{ course: string }> };

/** Saves the cover: a default one, or the author's own picture and where it sits. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member, input) => saveCover(member, Number((await params).course), input as Parameters<typeof saveCover>[2]));
