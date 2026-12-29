"use client";

import { useAnswer } from "@patria/platform-kit/parts/answer-line";
import { Button } from "@patria/platform-kit/parts/button";
import { useChange } from "@/use-change";
import { lessonRefused } from "./words";

/** Takes the bookmark off a lesson. The line above the list says so, and can put it back. Its note stays. */
export function RemoveBookmark({ id, title }: { id: number; title: string }) {
  const { send, busy } = useChange();
  const { say } = useAnswer();
  const path = `/api/my-learning/lessons/${id}/bookmarked`;

  async function putBack() {
    const got = await send("PUT", path);
    say(got.ok ? { text: `${title} is bookmarked again.` } : { text: lessonRefused(got.why), bad: true });
  }
  async function remove() {
    const got = await send("DELETE", path);
    say(got.ok ? { text: `${title} isn't bookmarked any more.`, act: { label: "Put it back", run: putBack } } : { text: lessonRefused(got.why), bad: true });
  }
  return (
    <Button size="sm" loading={busy} busyLabel="Removing" onClick={() => void remove()}>
      Remove bookmark
    </Button>
  );
}
