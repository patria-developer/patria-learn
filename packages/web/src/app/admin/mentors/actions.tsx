"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { useAnswer } from "@patria/platform-kit/parts/answer-line";
import { Button } from "@patria/platform-kit/parts/button";
import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { Dialog } from "@patria/platform-kit/parts/dialog";
import { Field } from "@patria/platform-kit/parts/field";
import { Form } from "@patria/platform-kit/parts/form";
import { Row } from "@patria/platform-kit/parts/row";
import { Textarea } from "@patria/platform-kit/parts/textarea";
import { useState } from "react";
import { limits } from "@/limits";
import { answerRefused, roleRefused } from "../words";
import { useChange } from "../use-change";

const answers = {
  approved: {
    label: "Approve",
    busy: "Approving",
    title: (name: string) => `Make ${name} a mentor?`,
    description: "They can write and publish courses from their next page on.",
    help: "Such as a welcome. They read it on their page.",
    said: (name: string) => `${name} is a mentor now.`,
  },
  declined: {
    label: "Decline",
    busy: "Declining",
    title: (name: string) => `Decline the application of ${name}?`,
    description: "They stay a student, and can change what they wrote and send it again.",
    help: "Say what is missing. They read it on their page.",
    said: (name: string) => `You declined the application of ${name}. They can send it again.`,
  },
};

/** The two answers to an application. Each opens a dialog with room for a note. */
export const AnswerButtons = (application: { id: number; name: string }) => (
  <>
    <Answering {...application} answer="approved" />
    <Answering {...application} answer="declined" />
  </>
);

function Answering({ id, name, answer }: { id: number; name: string; answer: keyof typeof answers }) {
  const words = answers[answer];
  const { send, busy } = useChange();
  const { say } = useAnswer();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string>();
  const left = limits.adminNote - note.length;

  async function press() {
    setProblem(undefined);
    const got = await send("PUT", `/api/admin/mentors/applications/${id}`, { answer, note });
    // The list is new by now, and the application may have left it with this dialog.
    if (!got.ok && got.why !== "changed" && got.why !== "gone") return setProblem(answerRefused(got.why));
    setOpen(false);
    say(got.ok ? { text: words.said(name) } : { text: answerRefused(got.why), bad: true });
  }

  return (
    <Dialog trigger={{ label: words.label, variant: "outline", size: "sm" }} title={words.title(name)} description={words.description} open={open} onOpenChange={setOpen} keepOnOutsideClick>
      <Form onSubmit={() => void press()}>
        <Field label="A note, if you like" help={words.help} count={left <= 50 ? `${left} ${left === 1 ? "letter" : "letters"} left` : undefined}>
          <Textarea value={note} maxLength={limits.adminNote} rows={3} oneLine onValueChange={setNote} />
        </Field>
        {problem && <Alert tone="danger" title={problem} />}
        <Row>
          <Button type="submit" variant="primary" loading={busy} busyLabel={words.busy}>
            {words.label}
          </Button>
        </Row>
      </Form>
    </Dialog>
  );
}

export function RoleButton({ id, name, role }: { id: string; name: string; role: "student" | "mentor" }) {
  const { send, busy } = useChange();
  const { say } = useAnswer();
  const [problem, setProblem] = useState<string>();

  async function give() {
    const got = await send("PUT", `/api/admin/mentors/${id}`);
    say(got.ok ? { text: `${name} is a mentor now.` } : { text: `${name} isn't a mentor yet. ${roleRefused(got.why)}`, bad: true });
  }

  if (role === "student") {
    return (
      <Button size="sm" loading={busy} busyLabel="Changing" onClick={() => void give()}>
        Make a mentor
      </Button>
    );
  }
  return (
    <ConfirmDialog
      trigger={{ label: "Take the role away", variant: "outline", size: "sm" }}
      title={`Take the role away from ${name}?`}
      description="They can't write from their next page on. What they published stays online, and they can still unpublish and delete it."
      confirmLabel="Take it away"
      busyLabel="Taking it away"
      tone="danger"
      errorMessage={problem}
      onConfirm={async () => {
        const got = await send("DELETE", `/api/admin/mentors/${id}`);
        if (got.ok) return say({ text: `${name} is a student now.`, act: { label: "Give it back", run: give } });
        if (got.why === "gone") return say({ text: roleRefused(got.why), bad: true });
        setProblem(roleRefused(got.why));
        throw new Error(got.why);
      }}
    />
  );
}
