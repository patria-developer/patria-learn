import { answer, robotsTxt } from "../../server/search-files";
import { settings } from "../../server/settings";

// Read on every visit: the image is built without settings.
export const dynamic = "force-dynamic";

export function GET() {
  const { SITE_ADDRESS, OPEN_TO_SEARCH } = settings();
  return answer(robotsTxt(SITE_ADDRESS, OPEN_TO_SEARCH === "yes"), "text/plain");
}
