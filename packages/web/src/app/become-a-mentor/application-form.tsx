"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Button } from "@patria/platform-kit/parts/button";
import { Field } from "@patria/platform-kit/parts/field";
import { Form } from "@patria/platform-kit/parts/form";
import { Input } from "@patria/platform-kit/parts/input";
import { Row } from "@patria/platform-kit/parts/row";
import { Text } from "@patria/platform-kit/parts/text";
import { Textarea } from "@patria/platform-kit/parts/textarea";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { change } from "@/change";
import { focusSoon } from "@/focus";
import { limits } from "@/limits";
import { findUnsaved, forgetUnsaved, keepUnsaved } from "@/unsaved";
import { applyNo, empty, missing, type Fields } from "./words";

/** Where the tab keeps what is typed until it is sent. */
const path = "/api/mentor-applications";
const names = Object.keys(empty) as (keyof Fields)[];
const idOf = (name: keyof Fields) => `application-${name}`;
const left = (most: number, text: string) => (most - text.length <= most / 10 ? `${most - text.length} ${most - text.length === 1 ? "letter" : "letters"} left` : undefined);

/** `before`: what they sent the last time, to go on from. */
export function ApplicationForm({ memberId, before }: { memberId: string; before?: Fields }) {
  const router = useRouter();
  const start = before ?? empty;
  const [fields, setFields] = useState(start);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [problem, setProblem] = useState<string>();
  // The button shows it's busy a moment later than a second press can come.
  const sent = useRef(false);
  // Two fields can change between two drawings: both were typed in before the page's script worked.
  const latest = useRef(fields);
  useLayoutEffect(() => {
    latest.current = fields;
  });
  // Put back without asking: nothing on the server is replaced by it. Read after the first drawing, because the server
  // doesn't know about it.
  useEffect(() => {
    const kept = findUnsaved<Fields>(memberId, path)?.value;
    if (kept) setFields({ ...empty, ...kept });
  }, [memberId]);

  function set(part: Partial<Fields>) {
    const next = (latest.current = { ...latest.current, ...part });
    setFields(next);
    setProblem(undefined);
    // Back to how it started there is nothing to keep, or signing out would ask about it.
    if (names.every((name) => next[name].trim() === start[name].trim())) forgetUnsaved(memberId, path);
    else keepUnsaved(memberId, path, { value: next, revision: 0 });
  }

  async function send() {
    setTried(true);
    const first = names.find((name) => missing(fields)[name]);
    if (first) return focusSoon(() => document.getElementById(idOf(first)));
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setProblem(undefined);
    const answer = await change("POST", path, fields);
    sent.current = false;
    setBusy(false);
    if (!answer.ok) return setProblem(applyNo(answer.why));
    forgetUnsaved(memberId, path);
    // The page now shows the application in the form's place, and says that it waits.
    startTransition(() => router.refresh());
    focusSoon(() => document.querySelector<HTMLElement>("h1"));
  }

  const errors = tried ? missing(fields) : {};
  return (
    <Form onSubmit={() => void send()}>
      <Field label="Who you are, in one line" id={idOf("headline")} help="Such as “Backend developer, 6 years with PostgreSQL”." error={errors.headline} count={left(limits.headline, fields.headline)}>
        <Input value={fields.headline} maxLength={limits.headline} onValueChange={(headline) => set({ headline })} autoComplete="off" />
      </Field>
      <Field label="About you" id={idOf("bio")} help="What you do, and why you want to teach." error={errors.bio} count={left(limits.bio, fields.bio)}>
        <Textarea value={fields.bio} maxLength={limits.bio} rows={6} onValueChange={(bio) => set({ bio })} />
      </Field>
      <Field label="What you can teach" id={idOf("expertise")} help="Such as “SQL, Docker and designing an API”." error={errors.expertise} count={left(limits.expertise, fields.expertise)}>
        <Textarea value={fields.expertise} maxLength={limits.expertise} rows={2} oneLine onValueChange={(expertise) => set({ expertise })} />
      </Field>
      <Field label="A link to your work, if you have one" id={idOf("portfolioUrl")} help="GitHub, a portfolio, or something you wrote." error={errors.portfolioUrl}>
        <Input type="url" value={fields.portfolioUrl} onValueChange={(portfolioUrl) => set({ portfolioUrl })} autoComplete="off" />
      </Field>
      {problem && <Alert tone="danger" title={problem} />}
      <Row>
        <Button type="submit" variant="primary" loading={busy || refreshing} busyLabel="Sending">
          {before ? "Send again" : "Send application"}
        </Button>
        <Text size="sm" tone="muted">
          Only admins read this.
        </Text>
      </Row>
    </Form>
  );
}
