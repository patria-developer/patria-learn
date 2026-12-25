"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { Button } from "@patria/platform-kit/parts/button";
import { CourseSketch } from "@patria/platform-kit/parts/course-sketch";
import { Field } from "@patria/platform-kit/parts/field";
import { Form } from "@patria/platform-kit/parts/form";
import { Input } from "@patria/platform-kit/parts/input";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Row } from "@patria/platform-kit/parts/row";
import { Split } from "@patria/platform-kit/parts/split";
import { Stack } from "@patria/platform-kit/parts/stack";
import { Text } from "@patria/platform-kit/parts/text";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { change } from "@/change";
import { limits } from "@/limits";
import { cleanLine } from "@/text";
import { findUnsaved, forgetUnsaved, keepUnsaved } from "@/unsaved";
import { beforeReaders, createNo } from "../words";

/** Where the tab keeps what is typed until the course is made. */
const path = "/api/my-courses/new";

/** Starts a course with its title. Everything else is on the course's own page, which opens next. */
export function NewCourseForm({ memberId, author }: { memberId: string; author: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // The button shows it's busy a moment later than a second press can come.
  const sent = useRef(false);
  // Put back without asking: there is nothing on the server it could replace. Read after the first drawing, because the
  // server doesn't know about it.
  useEffect(() => {
    const kept = findUnsaved<{ title: string }>(memberId, path)?.value;
    if (kept) setTitle(kept.title);
  }, [memberId]);
  function edit(next: string) {
    setTitle(next);
    setProblem(undefined);
    // A form that says nothing again has nothing to keep, or signing out would ask about it.
    if (!next.trim()) forgetUnsaved(memberId, path);
    else keepUnsaved(memberId, path, { value: { title: next }, revision: 0 });
  }

  async function create() {
    setTried(true);
    if (sent.current || !cleanLine(title)) return;
    sent.current = true;
    setBusy(true);
    setProblem(undefined);
    const answer = await change<{ course: { id: number } }>("POST", "/api/my-courses", { title });
    if (answer.ok) {
      forgetUnsaved(memberId, path);
      // Replaced, so Back doesn't show the form of a course that is made.
      return router.replace(`/my-courses/${answer.course.id}`);
    }
    sent.current = false;
    setBusy(false);
    setProblem(createNo(answer.why));
  }

  const left = limits.title - title.length;
  return (
    <Split
      side={
        <Stack gap="sm">
          <Text size="sm" tone="muted">
            In the catalog
          </Text>
          <CourseSketch title={cleanLine(title) || "Your course"} faint={!cleanLine(title)} author={author} headingLevel={2} />
        </Stack>
      }
    >
      <Stack gap="lg">
        <PageHeader above={<Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: "New course" }]} />} title="Write a course" />
        <Form onSubmit={() => void create()}>
          <Field label="What is your course called?" error={tried && !cleanLine(title) ? beforeReaders.title : undefined} count={left <= 20 ? `${left} ${left === 1 ? "letter" : "letters"} left` : undefined}>
            <Input large value={title} maxLength={limits.title} onValueChange={edit} autoComplete="off" autoFocus />
          </Field>
          {problem && <Alert tone="danger" title={problem} />}
          <Row>
            <Button type="submit" variant="primary" loading={busy} busyLabel="Starting the course">
              Start the course
            </Button>
          </Row>
        </Form>
      </Stack>
    </Split>
  );
}
