/**
 * The one address of the sign-in library that is open: where the sign-in server sends the browser back to. Everything
 * else it offers answers 404, because it would let a member change their name or hand the browser their email.
 */
import { signInAuth, signInIsSetUp } from "../../../../server/auth";
import { settings } from "../../../../server/settings";
import { whatWentWrong } from "../../../../server/what-went-wrong";

const callback = "/api/auth/callback/google";
/** The sign-in server is asked for a token on the way, and nothing else limits how long that takes. */
const patience = 15_000;

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request: Request) {
  if (new URL(request.url).pathname !== callback || !signInIsSetUp()) return notFound();
  const failed = (error: string) => Response.redirect(`${settings().SITE_ADDRESS}/sign-in?error=${error}`, 303);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<"unreachable">((done) => (timer = setTimeout(done, patience, "unreachable")));
  try {
    const answer = await Promise.race([signInAuth().handler(request), tooLong]);
    if (answer === "unreachable") return failed(answer);
    // A 500 happens when Google's new email address is already another member's.
    return answer.status >= 500 ? failed("failed") : answer;
  } catch (error) {
    console.error("Sign-in failed:", whatWentWrong(error));
    return failed("failed");
  } finally {
    clearTimeout(timer);
  }
}

export { notFound as DELETE, notFound as HEAD, notFound as OPTIONS, notFound as PATCH, notFound as POST, notFound as PUT };
