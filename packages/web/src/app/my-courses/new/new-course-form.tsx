"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Button } from "@patria/platform-kit/parts/button";
import { Form } from "@patria/platform-kit/parts/form";
import { Row } from "@patria/platform-kit/parts/row";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { change } from "@/change";
import { cleanLine } from "@/text";
import { findUnsaved, forgetUnsaved, keepUnsaved } from "@/unsaved";
import { DetailFields, type Details, type Topic } from "../fields";
import { createNo, needs } from "../words";

/** Where the tab keeps the form until the course is made. */
const path = "/api/my-courses/new";
const blank: Details = { title: "", description: "", level: "Beginner", topicId: 0, cover: "indigo" };

export function NewCourseForm({ memberId, topics }: { memberId: string; topics: Topic[] }) {
  const router = useRouter();
  const [details, setDetails] = useState(blank);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // The button shows it's busy a moment later than a second press can come.
  const sent = useRef(false);
  // Put back without asking: there is nothing on the server it could replace. Read after the first drawing, because the
  // server doesn't know about it.
  useEffect(() => {
    const kept = findUnsaved<Details>(memberId, path)?.value;
    // Its topic may have been hidden or removed meanwhile.
    if (kept) setDetails({ ...kept, topicId: topics.some((topic) => topic.id === kept.topicId) ? kept.topicId : 0 });
  }, [memberId]); // eslint-disable-line react-hooks/exhaustive-deps
  function edit(next: Details) {
    setDetails(next);
    // A form that says nothing again has nothing to keep, or signing out would ask about it.
    const nothing = !next.title.trim() && !next.description.trim() && next.level === blank.level && next.topicId === blank.topicId && next.cover === blank.cover;
    if (nothing) forgetUnsaved(memberId, path);
    else keepUnsaved(memberId, path, { value: next, revision: 0 });
  }
  const errors = tried ? { title: cleanLine(details.title) ? undefined : needs.title, topic: details.topicId ? undefined : needs.topic } : {};

  async function create() {
    setTried(true);
    if (sent.current || !cleanLine(details.title) || !details.topicId) return;
    sent.current = true;
    setBusy(true);
    setProblem(undefined);
    const answer = await change<{ course: { id: number } }>("POST", "/api/my-courses", details);
    if (answer.ok) {
      forgetUnsaved(memberId, path);
      // Replaced, so Back doesn't show the form of a course that is made.
      return router.replace(`/my-courses/${answer.course.id}`);
    }
    sent.current = false;
    setBusy(false);
    setProblem(createNo(answer.why));
  }

  return (
    <Form onSubmit={() => void create()}>
      <DetailFields value={details} onChange={edit} topics={topics} errors={errors} />
      {(errors.title || errors.topic) && <Alert tone="danger" title="Not created yet">{[errors.title, errors.topic].filter(Boolean).join(" ")}</Alert>}
      {problem && <Alert tone="danger" title={problem} />}
      <Row>
        <Button type="submit" variant="primary" loading={busy} busyLabel="Creating course">
          Create course
        </Button>
      </Row>
    </Form>
  );
}
