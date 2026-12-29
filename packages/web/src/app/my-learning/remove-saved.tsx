"use client";

import { useAnswer } from "@patria/platform-kit/parts/answer-line";
import { Button } from "@patria/platform-kit/parts/button";
import { useChange } from "@/use-change";
import { saveRefused } from "./words";

/** Takes a course off the list. The line above the list says so, and can put it back. */
export function RemoveSaved({ id, title }: { id: number; title: string }) {
  const { send, busy } = useChange();
  const { say } = useAnswer();
  const path = `/api/my-learning/courses/${id}`;

  async function putBack() {
    const got = await send("PUT", path);
    say(got.ok ? { text: `${title} is saved again.` } : { text: saveRefused(got.why), bad: true });
  }
  async function remove() {
    const got = await send("DELETE", path);
    say(got.ok ? { text: `${title} is off this list.`, act: { label: "Save it again", run: putBack } } : { text: saveRefused(got.why), bad: true });
  }
  return (
    <Button size="sm" loading={busy} busyLabel="Removing" onClick={() => void remove()}>
      Remove
    </Button>
  );
}
