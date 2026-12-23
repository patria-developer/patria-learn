"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Button } from "@patria/platform-kit/parts/button";
import { Row } from "@patria/platform-kit/parts/row";
import { Stack } from "@patria/platform-kit/parts/stack";
import { Text } from "@patria/platform-kit/parts/text";

type Props = {
  /** The server got something newer since. */
  older: boolean;
  /** What using them would replace, beyond what's on the page. */
  cost?: string;
  onUse: () => void;
  onThrowAway: () => void;
};

/** Changes an earlier visit never saved. They are never put back without a yes. */
export function FoundOffer({ older, cost, onUse, onThrowAway }: Props) {
  return (
    <Alert title="You have changes that weren't saved">
      <Stack gap="sm">
        <Text size="sm">
          {older
            ? `The server has something newer than these changes. Below is what it has now. Using your changes replaces it.${cost ? ` ${cost}` : ""}`
            : "Below is what was saved. Choose what to do, then carry on."}
        </Text>
        <Row>
          <Button variant="primary" onClick={onUse}>
            Use them
          </Button>
          <Button variant="outline" onClick={onThrowAway}>
            Throw away
          </Button>
        </Row>
      </Stack>
    </Alert>
  );
}
