"use client";

import { useAnswer } from "@patria/platform-kit/parts/answer-line";
import { Button } from "@patria/platform-kit/parts/button";
import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { NameForm } from "@patria/platform-kit/parts/name-form";
import { Text } from "@patria/platform-kit/parts/text";
import { TopicRows } from "@patria/platform-kit/parts/topic-rows";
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

/** Lets the author of a course publish it again, and says so. Both the row's button and the answer's use it. */
function useAllow() {
  const router = useRouter();
  const { say } = useAnswer();
  return async (id: number, title: string, author: string) => {
    const answer = await change("DELETE", `/api/admin/courses/${id}/taken-off`);
    router.refresh();
    if (answer.ok) return say({ text: `${author} can publish “${title}” again. It is not back on the catalog until they do.` });
    if (answer.why === "gone") return say({ text: allowRefused(answer.why), bad: true });
    say({ text: `“${title}” is still taken off. ${allowRefused(answer.why)}`, bad: true });
  };
}

export function TakeOff({ id, title, author }: { id: number; title: string; author: string }) {
  const { send } = useChange();
  const { say } = useAnswer();
  const allow = useAllow();
  const [problem, setProblem] = useState<string>();

  return (
    <ConfirmDialog
      trigger={{ label: "Take off", variant: "outline", size: "sm" }}
      title={`Take “${title}” off the catalog?`}
      description="Readers can't open it from now on. Its author can publish it again only after an admin allows it."
      confirmLabel="Take off"
      busyLabel="Taking off"
      tone="danger"
      errorMessage={problem}
      onConfirm={async () => {
        const answer = await send("PUT", `/api/admin/courses/${id}/taken-off`);
        if (answer.ok) return say({ text: `“${title}” is off the catalog. ${author} can publish it again only after you allow it.`, act: { label: "Allow again", run: () => allow(id, title, author) } });
        // The list is new by now, and the course may have left it with this dialog.
        if (answer.why === "changed" || answer.why === "gone") return say({ text: unpublishRefused(answer.why), bad: true });
        setProblem(unpublishRefused(answer.why));
        throw new Error(answer.why);
      }}
    />
  );
}

export function AllowAgain({ id, title, author }: { id: number; title: string; author: string }) {
  const allow = useAllow();
  const [busy, setBusy] = useState(false);

  return (
    <Button
      size="sm"
      loading={busy}
      busyLabel="Allowing"
      onClick={async () => {
        setBusy(true);
        await allow(id, title, author);
        setBusy(false);
      }}
    >
      Allow again
    </Button>
  );
}

export function AddTopic() {
  const { send, busy } = useChange();
  const { say } = useAnswer();
  const [problem, setProblem] = useState<string>();

  return (
    <NameForm
      label="New topic"
      submitLabel="Add topic"
      busyLabel="Adding"
      busy={busy}
      error={problem}
      onSubmit={async (name) => {
        const answer = await send("POST", "/api/admin/topics", { name });
        setProblem(answer.ok ? undefined : topicRefused(answer.why));
        if (answer.ok) say({ text: `${name.trim()} is a topic now. Authors can pick it, and the catalog shows it.` });
        return answer.ok;
      }}
    />
  );
}

type Topic = { id: number; name: string; hidden: boolean; courses: number };

/** The topics, each with "Rename", which turns its row into a field, and "Hide" or "Show". */
export function Topics({ topics }: { topics: Topic[] }) {
  const [renaming, setRenaming] = useState<number>();

  /** Leaves the field and puts the cursor back on "Rename". */
  const leave = (name: string) => {
    setRenaming(undefined);
    focusSoon(() => [...document.querySelectorAll<HTMLElement>('[role="group"] button')].find((button) => button.textContent === "Rename" && button.closest('[role="group"]')?.getAttribute("aria-label") === name));
  };

  return (
    <TopicRows
      label="Topics"
      rows={topics.map((topic) => ({
        id: topic.id,
        name: topic.name,
        hidden: topic.hidden,
        meta: topic.courses === 1 ? "1 published course" : `${topic.courses} published courses`,
        actions: <TopicActions {...topic} onRename={() => setRenaming(topic.id)} />,
        editing: renaming === topic.id ? <Rename {...topic} onLeave={() => leave(topic.name)} onDone={() => setRenaming(undefined)} /> : undefined,
      }))}
    />
  );
}

function Rename({ id, name, onLeave, onDone }: Topic & { onLeave: () => void; onDone: () => void }) {
  const { send, busy } = useChange();
  const { say } = useAnswer();
  const [problem, setProblem] = useState<string>();

  return (
    <NameForm
      label={`New name for ${name}`}
      submitLabel="Save"
      busyLabel="Saving"
      defaultValue={name}
      autoFocus
      busy={busy}
      error={problem}
      onCancel={onLeave}
      onSubmit={async (wanted) => {
        if (wanted.trim() === name) {
          onLeave();
          return false;
        }
        const answer = await send("PUT", `/api/admin/topics/${id}`, { name: wanted });
        setProblem(answer.ok ? undefined : topicRefused(answer.why));
        if (answer.ok) {
          onDone();
          say({ text: `${name} is now called ${wanted.trim()}. Its courses keep the topic, under the new name.` });
        }
        return false;
      }}
    />
  );
}

function TopicActions({ id, name, hidden, onRename }: Topic & { onRename: () => void }) {
  const { send, busy } = useChange();
  const { say, quiet } = useAnswer();
  const [problem, setProblem] = useState<string>();

  async function show() {
    setProblem(undefined);
    const answer = await send(hidden ? "DELETE" : "PUT", `/api/admin/topics/${id}/hidden`);
    if (answer.ok) say({ text: hidden ? `${name} is shown again.` : `${name} is hidden.` });
    else setProblem(topicRefused(answer.why));
  }

  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          quiet();
          onRename();
        }}
      >
        Rename
      </Button>
      <Button size="sm" loading={busy} busyLabel={hidden ? "Showing" : "Hiding"} onClick={show}>
        {hidden ? "Show" : "Hide"}
      </Button>
      {problem && (
        <Text size="sm" tone="danger">
          {problem}
        </Text>
      )}
    </>
  );
}
