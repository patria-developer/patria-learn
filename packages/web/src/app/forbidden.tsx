import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { siteName } from "@/site";

/** What `forbidden()` shows, with status 403. Only the admin pages call it, for a member who is no admin. */
export default function Forbidden() {
  return (
    <Page name="forbidden">
      <title>{`Only admins · ${siteName}`}</title>
      <StateMessage
        kind="refused"
        headingLevel={1}
        title="Only admins can open this page"
        description="Admins edit the topics, look after what is published and say who is a mentor. You can read every published course."
        action={
          <ButtonLink href="/" variant="primary">
            Go to the catalog
          </ButtonLink>
        }
      />
    </Page>
  );
}
