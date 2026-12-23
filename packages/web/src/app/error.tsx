"use client";

import { Button, Page, StateMessage } from "@patria/platform-kit";

/** Any page that can't load. The reason is in the server log, not on screen. */
export default function PageError({ retry }: { retry: () => void }) {
  return (
    <Page name="error">
      <StateMessage
        kind="error"
        headingLevel={1}
        title="This page didn't load"
        description="Something went wrong on our side. Try again now, or come back in a few minutes."
        action={<Button onClick={retry}>Try again</Button>}
      />
    </Page>
  );
}
