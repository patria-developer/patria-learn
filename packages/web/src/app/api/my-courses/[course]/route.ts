import { answer } from "@/server/api";
import { deleteCourse, saveCourse } from "@/server/writing";

type Props = { params: Promise<{ course: string }> };

/** Saves the details and the outline. */
export const PUT = (request: Request, { params }: Props) =>
  answer(request, async (member, input) => saveCourse(member, Number((await params).course), input as Parameters<typeof saveCourse>[2]));

export const DELETE = (request: Request, { params }: Props) => answer(request, async (member) => deleteCourse(member, Number((await params).course)));
