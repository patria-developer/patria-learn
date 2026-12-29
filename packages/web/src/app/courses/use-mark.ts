"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { change } from "@/change";
import { lessonRefused } from "../my-learning/words";

/** What a member puts on a lesson and takes off again: that it is finished, or a bookmark. `before`: it was there when the page came. */
export function useMark(lesson: number, kind: "finished" | "bookmarked", before: boolean) {
  const router = useRouter();
  const [on, setOn] = useState(before);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function press() {
    setBusy(true);
    const got = await change(on ? "DELETE" : "PUT", `/api/my-learning/lessons/${lesson}/${kind}`);
    setBusy(false);
    setProblem(got.ok ? undefined : lessonRefused(got.why));
    // After a refusal the page stays as it is: a lesson that was unpublished meanwhile would vanish while it is being read.
    if (!got.ok) return;
    setOn(!on);
    // The list of lessons beside it gets its mark, and Back shows what is true now.
    router.refresh();
  }
  return { on, problem, button: { loading: busy, busyLabel: "Saving", onClick: () => void press() } };
}
