import { ButtonLink, Page, StateMessage } from "@patria/platform-kit";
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
        action={<ButtonLink href="/">Go to the catalog</ButtonLink>}
      />
    </Page>
  );
}
