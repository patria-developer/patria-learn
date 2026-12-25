import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { siteName } from "@/site";

/** What `forbidden()` shows, with status 403. Only the admin page calls it, for a member who is no admin. */
export default function Forbidden() {
  return (
    <Page name="forbidden">
      <title>{`Only admins · ${siteName}`}</title>
      <StateMessage
        kind="refused"
        headingLevel={1}
        title="Only admins can open this page"
        description="Admins edit the topics and look after what is published. You can read every published course and write your own."
        action={
          <>
            <ButtonLink href="/" variant="primary">
              Go to the catalog
            </ButtonLink>
            <ButtonLink href="/my-courses">My courses</ButtonLink>
          </>
        }
      />
    </Page>
  );
}
