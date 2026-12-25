"use client";

import { Button } from "@patria/platform-kit/parts/button";
import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { Dialog } from "@patria/platform-kit/parts/dialog";
import { NameForm } from "@patria/platform-kit/parts/name-form";
import { Text } from "@patria/platform-kit/parts/text";
import { useToast } from "@patria/platform-kit/parts/toast";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { change } from "../../change";
import { focusSoon } from "../../focus";
import { allowRefused, topicRefused, unpublishRefused } from "./words";

/** Sends one change. The page is asked for again afterwards, also after a refusal: it may show something old. */
function useChange() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const send = async (method: "POST" | "PUT" | "DELETE", path: string, input?: unknown) => {
    setSending(true);
    const answer = await change(method, path, input);
    setSending(false);
    startTransition(() => router.refresh());
    return answer;
  };
  return { send, busy: sending || refreshing };
}

/** The course leaves the list and takes its buttons along, so the focus goes to that section's heading. */
const focusSection = (title: string) => focusSoon(() => [...document.querySelectorAll("h2")].find((heading) => heading.textContent === title));

export function Unpublish({ id, title }: { id: number; title: string }) {
  const { send } = useChange();
  const toast = useToast();
  const [problem, setProblem] = useState<string>();

  return (
    <ConfirmDialog
      trigger={{ label: "Unpublish", variant: "outline", size: "sm" }}
      title={`Unpublish “${title}”?`}
      description="Readers can't open it from now on. Its author can't publish it again until an admin allows it."
      confirmLabel="Unpublish"
      busyLabel="Unpublishing"
      tone="danger"
      errorMessage={problem}
      onConfirm={async () => {
        const answer = await send("PUT", `/api/admin/courses/${id}/taken-off`);
        if (answer.ok || answer.why === "changed" || answer.why === "gone") focusSection("Newest courses");
        if (answer.ok) return toast({ title: `Unpublished “${title}”`, description: "It's under Taken off by an admin." });
        // The list is new by now, and the course may have left it with this dialog.
        if (answer.why === "changed" || answer.why === "gone") return toast({ title: unpublishRefused(answer.why), tone: "error" });
        setProblem(unpublishRefused(answer.why));
        throw new Error(answer.why);
      }}
    />
  );
}

export function AllowAgain({ id, title }: { id: number; title: string }) {
  const { send, busy } = useChange();
  const toast = useToast();
  const [problem, setProblem] = useState<string>();

  async function allow() {
    setProblem(undefined);
    const answer = await send("DELETE", `/api/admin/courses/${id}/taken-off`);
    if (answer.ok || answer.why === "gone") focusSection("Taken off by an admin");
    if (answer.ok) toast({ title: `The author of “${title}” can publish it again` });
    else if (answer.why === "gone") toast({ title: allowRefused(answer.why), tone: "error" });
    else setProblem(allowRefused(answer.why));
  }

  return (
    <>
      <Button size="sm" loading={busy} busyLabel="Allowing" onClick={allow}>
        Allow again
      </Button>
      {problem && (
        <Text size="sm" tone="danger">
          {problem}
        </Text>
      )}
    </>
  );
}

export function AddTopic() {
  const { send, busy } = useChange();
  const toast = useToast();
  const [problem, setProblem] = useState<string>();

  return (
    <NameForm
      label="New topic"
      submitLabel="Add topic"
      busyLabel="Adding"
      primary
      busy={busy}
      error={problem}
      onSubmit={async (name) => {
        const answer = await send("POST", "/api/admin/topics", { name });
        setProblem(answer.ok ? undefined : topicRefused(answer.why));
        if (answer.ok) toast({ title: "Topic added" });
        return answer.ok;
      }}
    />
  );
}

export function TopicActions({ id, name, hidden }: { id: number; name: string; hidden: boolean }) {
  const { send, busy } = useChange();
  const toast = useToast();
  const [renaming, setRenaming] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [hideProblem, setHideProblem] = useState<string>();

  async function show() {
    setHideProblem(undefined);
    const answer = await send(hidden ? "DELETE" : "PUT", `/api/admin/topics/${id}/hidden`);
    if (answer.ok) toast({ title: hidden ? `${name} is shown again` : `${name} is hidden` });
    else setHideProblem(topicRefused(answer.why));
  }

  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          setProblem(undefined);
          setRenaming(true);
        }}
      >
        Rename
      </Button>
      <Button size="sm" loading={busy} busyLabel={hidden ? "Showing" : "Hiding"} onClick={show}>
        {hidden ? "Show" : "Hide"}
      </Button>
      {hideProblem && (
        <Text size="sm" tone="danger">
          {hideProblem}
        </Text>
      )}
      <Dialog title={`Rename ${name}`} description="Its courses keep the topic, under the new name." open={renaming} onOpenChange={setRenaming}>
        <NameForm
          label="New name"
          submitLabel="Rename"
          busyLabel="Renaming"
          defaultValue={name}
          busy={busy}
          error={problem}
          onSubmit={async (wanted) => {
            const answer = await send("PUT", `/api/admin/topics/${id}`, { name: wanted });
            setProblem(answer.ok ? undefined : topicRefused(answer.why));
            if (answer.ok) setRenaming(false);
            // The field is made anew when the dialog opens again.
            return false;
          }}
        />
      </Dialog>
    </>
  );
}
