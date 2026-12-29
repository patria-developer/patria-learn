"use client";

import { Answer } from "@patria/platform-kit/parts/answer";
import { Button } from "@patria/platform-kit/parts/button";
import { LessonTools } from "@patria/platform-kit/parts/lesson-tools";
import { Row } from "@patria/platform-kit/parts/row";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { change } from "@/change";
import { finishRefused } from "../my-learning/words";

/** Under a lesson: the member who reads it marks it as finished, or takes that back. A visitor doesn't get this button. */
export function FinishLesson({ id, finished: before }: { id: number; finished: boolean }) {
  const router = useRouter();
  const [finished, setFinished] = useState(before);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function press() {
    setBusy(true);
    const got = await change(finished ? "DELETE" : "PUT", `/api/my-learning/lessons/${id}/finished`);
    setBusy(false);
    setProblem(got.ok ? undefined : finishRefused(got.why));
    // After a refusal the page stays as it is: a lesson that was unpublished meanwhile would vanish while it is being read.
    if (!got.ok) return;
    setFinished(!finished);
    // The list of lessons beside it gets its mark.
    router.refresh();
  }
  return (
    <LessonTools>
      <Row>
        <Button icon={finished ? undefined : "check"} loading={busy} busyLabel="Saving" onClick={() => void press()}>
          {finished ? "Mark as not finished" : "Mark as finished"}
        </Button>
        <Answer bad={problem !== undefined}>
          {problem ??
            (finished && (
              <>
                Finished. <TextLink href="/my-learning">See My learning</TextLink>
              </>
            ))}
        </Answer>
      </Row>
    </LessonTools>
  );
}
