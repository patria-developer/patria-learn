import { answer } from "../../../server/api";
import { apply } from "../../../server/applications";

/** Asks to become a mentor: `{ headline, bio, expertise, portfolioUrl }`. */
export const POST = (request: Request) => answer(request, apply);
