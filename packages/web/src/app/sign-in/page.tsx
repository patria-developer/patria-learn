import { Alert } from "@patria/platform-kit/parts/alert";
import { GoogleButton } from "@patria/platform-kit/parts/google-button";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Stack } from "@patria/platform-kit/parts/stack";
import { Text } from "@patria/platform-kit/parts/text";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "@/address";
import { signInIsSetUp } from "@/server/auth";
import { pageTags } from "@/server/link-tags";
import { currentMember } from "@/server/member";
import { signIn } from "./actions";

export const generateMetadata = (): Promise<Metadata> => pageTags({ path: "/sign-in", title: "Sign in", description: "Only writing a course needs an account. Reading needs none." });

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
  return (
    <Page name="sign-in" width="narrow">
      <PageHeader title="Sign in" description="Only writing a course needs an account. Reading needs none." />
      {!ready ? (
        <Alert title="Signing in isn't set up yet">Nobody can sign in on this site for now. Reading works as usual.</Alert>
      ) : (
        <Stack align="start">
          {error !== undefined && (
            <Alert tone="danger" title="You're not signed in">
              {sentences.get(String(error)) ?? "Signing in didn't work. Try again."}
            </Alert>
          )}
          <GoogleButton action={signIn} fields={{ next: to }} />
          <Text size="sm" tone="muted">
            We keep your name, picture and email address from Google. Your email address is never shown.
          </Text>
        </Stack>
      )}
    </Page>
  );
}
