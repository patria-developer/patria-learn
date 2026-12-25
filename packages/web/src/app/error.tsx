"use client";

import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { useEffect, useTransition } from "react";
import { siteName } from "@/site";

/** "Try again" had the focus when it was pressed. A try that fails draws this page anew, which hands the focus back. */
let pressedWithFocus = false;

/** Any page that can't load. The reason is in the server log, not on screen. */
export default function PageError({ retry }: { retry: () => void }) {
  const [trying, startTrying] = useTransition();
  useEffect(() => {
    if (!pressedWithFocus) return;
    pressedWithFocus = false;
    document.querySelector<HTMLElement>('main[data-page="error"] button')?.focus();
  }, []);
  function tryAgain() {
    pressedWithFocus = document.activeElement instanceof HTMLButtonElement;
    startTrying(retry);
  }
  return (
    <Page name="error">
      {/* A page that failed has no metadata of its own, so the tab gets its title here. */}
      <title>{`This page didn't load · ${siteName}`}</title>
      <StateMessage
        kind="error"
        headingLevel={1}
        title="This page didn't load"
        description="Something went wrong on our side. Try again now, or come back in a few minutes."
        action={
          <>
            <Button variant="primary" loading={trying} busyLabel="Trying again" onClick={tryAgain}>
              Try again
            </Button>
            <ButtonLink href="/">Go to the catalog</ButtonLink>
          </>
        }
      />
    </Page>
  );
}
