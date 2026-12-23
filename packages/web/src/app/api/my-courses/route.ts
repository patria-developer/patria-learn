import { answer } from "@/server/api";
import { createCourse, type CourseDetails } from "@/server/writing";

/** Makes a draft. */
export const POST = (request: Request) => answer(request, (member, input) => createCourse(member, input as CourseDetails));
