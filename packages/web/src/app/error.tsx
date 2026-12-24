"use client";

import { Button } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { siteName } from "@/site";

/** Any page that can't load. The reason is in the server log, not on screen. */
export default function PageError({ retry }: { retry: () => void }) {
  return (
    <Page name="error" width="narrow">
      {/* A page that failed has no metadata of its own, so the tab gets its title here. */}
      <title>{`This page didn't load · ${siteName}`}</title>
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
