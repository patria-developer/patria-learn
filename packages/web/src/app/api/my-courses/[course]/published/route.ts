import { answer } from "@/server/api";
import { publish, unpublish } from "@/server/writing";

type Props = { params: Promise<{ course: string }> };

/** Publishes the course. */
export const PUT = (request: Request, { params }: Props) => answer(request, async (member) => publish(member, Number((await params).course)));

/** Takes it off the catalog. */
export const DELETE = (request: Request, { params }: Props) => answer(request, async (member) => unpublish(member, Number((await params).course)));
