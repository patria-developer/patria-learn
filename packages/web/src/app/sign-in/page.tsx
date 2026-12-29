import { GoogleButton } from "@patria/platform-kit/parts/google-button";
import { Page } from "@patria/platform-kit/parts/page";
import { SignInDoor } from "@patria/platform-kit/parts/sign-in-door";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "@/address";
import { signInIsSetUp } from "@/server/auth";
import { pageTags } from "@/server/link-tags";
import { currentMember } from "@/server/member";
import { signIn } from "./actions";

export const generateMetadata = (): Promise<Metadata> => pageTags({ path: "/sign-in", title: "Sign in", description: "Mentors sign in to write and publish courses. Reading needs no account." });

/** Why a sign-in didn't work, by the code in the address. Other words from the address are never shown. */
const sentences = new Map([
  ["access_denied", "You cancelled, so nothing happened."],
  ["email_not_verified", "Google hasn't verified the email address of that account. Verify it with Google, or pick another account."],
  ["account_not_linked", "That email address already belongs to a member who signed in with another Google account. Sign in with that one."],
  ["state_mismatch", "That sign-in took too long, or another one was started in a second tab. Try once more."],
  ["state_not_found", "That sign-in took too long, or another one was started in a second tab. Try once more."],
  ["unable_to_get_user_info", "Google didn't tell us who you are. Try again."],
  ["unreachable", "Google can't be reached right now. Try again in a minute. Reading works without signing in."],
]);

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; error?: string | string[] }> }) {
  const { next, error } = await searchParams;
  const to = safeNext(next);
  if (await currentMember()) redirect(to);
  const ready = signInIsSetUp();
  // What signing in is for depends on where the visitor was going.
  const lead = to === "/my-courses/new" ? "Then you can start your course." : to.startsWith("/my-courses/") ? "Then you can go on writing." : to === "/become-a-mentor" ? "Then you can ask to become a mentor." : undefined;
  const said = !ready
    ? "Signing in isn't set up yet. Nobody can sign in on this site for now. Reading works as usual."
    : error === undefined
      ? undefined
      : (sentences.get(String(error)) ?? "Signing in didn't work. Try again.");
  return (
    <Page name="sign-in">
      <SignInDoor lead={lead} said={said} back={{ label: "Back to the catalog", href: "/" }}>
        {ready && <GoogleButton action={signIn} fields={{ next: to }} />}
      </SignInDoor>
    </Page>
  );
}
