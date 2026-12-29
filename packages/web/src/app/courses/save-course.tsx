"use client";

import { Answer } from "@patria/platform-kit/parts/answer";
import { Button } from "@patria/platform-kit/parts/button";
import { Row } from "@patria/platform-kit/parts/row";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { change } from "@/change";
import { saveRefused } from "../my-learning/words";

/** Saves the course for the member who reads it, or forgets it again. A visitor doesn't get this button: reading asks nothing of them. */
export function SaveCourse({ id, saved: before }: { id: number; saved: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(before);
  const [problem, setProblem] = useState<string>();

  async function press() {
    setBusy(true);
    const got = await change(saved ? "DELETE" : "PUT", `/api/my-learning/courses/${id}`);
    setBusy(false);
    setProblem(got.ok ? undefined : saveRefused(got.why));
    // After a refusal the page stays as it is: a course that was unpublished meanwhile would vanish while it is being read.
    if (!got.ok) return;
    setSaved(!saved);
    // So that Back doesn't show this page as it was before.
    router.refresh();
  }
  return (
    <Row>
      {/* One button that changes its words, so the focus stays on it. */}
      <Button icon={saved ? undefined : "plus"} loading={busy} busyLabel={saved ? "Removing" : "Saving"} onClick={() => void press()}>
        {saved ? "Remove from My learning" : "Save course"}
      </Button>
      <Answer bad={problem !== undefined}>
        {problem ??
          (saved && (
            <>
              Saved. <TextLink href="/my-learning">See My learning</TextLink>
            </>
          ))}
      </Answer>
    </Row>
  );
}
