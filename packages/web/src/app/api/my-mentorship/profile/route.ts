import { answer } from "../../../../server/api";
import { saveMentorPage } from "../../../../server/mentors";

/** Saves the page of the mentor who asks. */
export const PUT = (request: Request) => answer(request, saveMentorPage);
