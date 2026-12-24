import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Page name="not-found" width="narrow">
      <StateMessage
        kind="not-found"
        headingLevel={1}
        title="This page doesn't exist"
        description="The link may be wrong, or the page was taken down."
        action={<ButtonLink href="/">Go to the catalog</ButtonLink>}
      />
    </Page>
  );
}
