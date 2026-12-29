import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { siteName } from "@/site";

/** The pages for writing, for a member who isn't a mentor. Status 403. */
export default function OnlyMentors() {
  return (
    <Page name="only-mentors">
      <title>{`Only mentors · ${siteName}`}</title>
      <StateMessage
        kind="refused"
        headingLevel={1}
        title="Only mentors can write courses"
        description="Every member starts as a student, and an admin makes someone a mentor. You can read every published course."
        action={
          <>
            <ButtonLink href="/become-a-mentor" variant="primary">
              Become a mentor
            </ButtonLink>
            <ButtonLink href="/">Go to the catalog</ButtonLink>
          </>
        }
      />
    </Page>
  );
}
