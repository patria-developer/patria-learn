import { BackButton } from "@patria/platform-kit/parts/back-button";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Page name="not-found">
      <StateMessage
        kind="not-found"
        headingLevel={1}
        title="This page doesn't exist"
        description="The link may be wrong, or the page was taken down."
        action={
          <>
            <ButtonLink href="/" variant="primary">
              Go to the catalog
            </ButtonLink>
            <BackButton />
          </>
        }
      />
    </Page>
  );
}
