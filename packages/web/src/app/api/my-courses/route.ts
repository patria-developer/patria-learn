import { answer } from "@/server/api";
import { createCourse, type NewCourse } from "@/server/writing";

/** Makes a draft. A title is all it needs. */
export const POST = (request: Request) => answer(request, (member, input) => createCourse(member, input as NewCourse));
