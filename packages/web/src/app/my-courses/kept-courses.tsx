"use client";

import { useAnswer } from "@patria/platform-kit/parts/answer-line";
import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { change } from "@/change";
import { deleteNo, unpublishNo } from "./words";

/**
 * What someone who isn't a mentor any more can still do with a course they wrote. `last`: it is the only one, so after
 * deleting it there is no list to come back to.
 */
export function KeptActions({ id, title, published, last }: { id: number; title: string; published: boolean; last: boolean }) {
  const router = useRouter();
  const { say } = useAnswer();
  const [problem, setProblem] = useState<string>();

  return (
    <>
      {published && (
        <ConfirmDialog
          trigger={{ label: "Unpublish", size: "sm" }}
          title={`Unpublish “${title}”?`}
          description="It leaves the catalog, and readers can't open it any more. Only a mentor can publish it again."
          confirmLabel="Unpublish"
          busyLabel="Unpublishing"
          errorMessage={problem}
          onConfirm={async () => {
            const answer = await change("DELETE", `/api/my-courses/${id}/published`);
            if (!answer.ok) {
              setProblem(unpublishNo(answer.why));
              throw new Error(answer.why);
            }
            say({ text: `Unpublished “${title}”. Readers can't open it any more.` });
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        trigger={{ label: "Delete", variant: "destructive", size: "sm" }}
        title={`Delete “${title}”?`}
        description="The course, its chapters and all its lessons are deleted. This can't be undone."
        confirmLabel="Delete course"
        busyLabel="Deleting"
        tone="danger"
        errorMessage={problem}
        onConfirm={async () => {
          const answer = await change("DELETE", `/api/my-courses/${id}`);
          if (!answer.ok && answer.why !== "gone") {
            setProblem(deleteNo(answer.why));
            throw new Error(answer.why);
          }
          if (last) router.replace("/");
          else say({ text: `Deleted “${title}”.` });
          // Also for the header, which has no link to this page any more after the last one.
          router.refresh();
        }}
      />
    </>
  );
}
