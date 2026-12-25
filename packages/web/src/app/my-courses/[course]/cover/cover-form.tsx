"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { Button } from "@patria/platform-kit/parts/button";
import { CourseSketch, CourseSketchRow } from "@patria/platform-kit/parts/course-sketch";
import { CoverFrame } from "@patria/platform-kit/parts/cover-frame";
import { CoverPicker } from "@patria/platform-kit/parts/cover-picker";
import { DoneNote } from "@patria/platform-kit/parts/done-note";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Row } from "@patria/platform-kit/parts/row";
import { Split } from "@patria/platform-kit/parts/split";
import { Stack } from "@patria/platform-kit/parts/stack";
import { Text } from "@patria/platform-kit/parts/text";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import type { CoverKind } from "@patria/platform-kit/parts/course-cover";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { change } from "@/change";
import { focusSoon } from "@/focus";
import { limits } from "@/limits";
import { newSave } from "@/saving";
import { uploadImage } from "@/upload-image";
import { coverKind } from "../../../cover";
import { LeaveGuard } from "../../leave-guard";
import { savedEvent } from "../../use-saving";
import { coverNo } from "../../words";

type Picture = { id: string; src: string; width: number; height: number; across: number; down: number; zoom: number };

type Course = {
  id: number;
  details: { title: string; description: string; level: string; cover: string };
  picture: Picture | null;
  outline: { lessons: { empty: boolean }[] }[];
  revision: number;
  status: "draft" | "published" | "unpublished";
};

/** What is picked on this page, and what is saved when the button is pressed. */
type Pick = { cover: CoverKind; picture: Picture | null };
const toSend = ({ cover, picture }: Pick) => ({ cover, picture: picture && { id: picture.id, across: picture.across, down: picture.down, zoom: picture.zoom } });
const same = (one: Pick, other: Pick) => JSON.stringify(toSend(one)) === JSON.stringify(toSend(other));

/** A course's cover: an own picture and the part of it that shows, or one of the default covers. */
export function CoverForm({ course, author }: { course: Course; author: string }) {
  const router = useRouter();
  const published = course.status === "published";
  const back = `/my-courses/${course.id}`;
  const stored: Pick = { cover: coverKind(course.details.cover) ?? "indigo", picture: course.picture };
  const [pick, setPick] = useState(stored);
  /** What the server has, as far as this page knows. */
  const [kept, setKept] = useState(stored);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [done, setDone] = useState(false);
  const dirty = !same(pick, kept);
  // The same number for the same thing sent again, so a lost answer doesn't make a quarrel.
  const last = useRef<{ what: string; save: string }>(undefined);
  const upload = useRef<AbortController>(undefined);
  useEffect(() => () => upload.current?.abort(), []);
  // The course's own page may still be saving as this one opens, and that moves the course on.
  useEffect(() => {
    const landed = () => router.refresh();
    addEventListener(savedEvent, landed);
    return () => removeEventListener(savedEvent, landed);
  }, [router]);
  // Closing the tab and reloading are asked about by the browser.
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [dirty]);

  function choose(next: Pick) {
    setPick(next);
    setDone(false);
    setProblem(undefined);
  }

  async function take(file: File) {
    setProblem(undefined);
    setDone(false);
    setUploading(true);
    upload.current = new AbortController();
    const answer = await uploadImage(file, upload.current.signal);
    setUploading(false);
    if ("problem" in answer) return setProblem(answer.problem);
    setPick((now) => ({ ...now, picture: { ...answer, src: `/images/${answer.id}`, across: 50, down: 50, zoom: 1 } }));
    focusSoon(() => document.querySelector<HTMLElement>("[aria-label='The cover picture']"));
  }

  async function save() {
    setSaving(true);
    setProblem(undefined);
    setDone(false);
    const what = JSON.stringify([course.revision, toSend(pick)]);
    if (last.current?.what !== what) last.current = { what, save: newSave() };
    const answer = await change("PUT", `/api/my-courses/${course.id}/cover`, { revision: course.revision, save: last.current.save, by: "hand", ...toSend(pick) });
    setSaving(false);
    if (!answer.ok) {
      // Saved somewhere else since this page opened: the next press goes on from there.
      if (answer.why === "changed") router.refresh();
      return setProblem(coverNo(answer.why));
    }
    setKept(pick);
    setDone(true);
    router.refresh();
  }

  const title = course.details.title;
  const lessonCount = course.outline.reduce((sum, chapter) => sum + chapter.lessons.filter((lesson) => !lesson.empty).length, 0);
  const picture = pick.picture ?? undefined;
  return (
    <Stack gap="lg">
      <PageHeader above={<Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: title, href: back }, { label: "Cover" }]} />} title="Cover" />
      <Split
        side={
          <Stack gap="lg">
            <Stack gap="sm">
              <Text size="sm" tone="muted">
                In the catalog
              </Text>
              <CourseSketch headingLevel={2} title={title} description={course.details.description} author={author} lessonCount={lessonCount} cover={pick.cover} picture={picture} />
            </Stack>
            <Stack gap="sm">
              <Text size="sm" tone="muted">
                In a list, and on a phone
              </Text>
              <CourseSketchRow title={title} line={`${course.details.level}, ${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}, ${author}`} cover={pick.cover} picture={picture} />
            </Stack>
          </Stack>
        }
      >
        <Stack gap="lg">
          <CoverFrame
            picture={picture}
            cover={pick.cover}
            busy={uploading}
            limit={`Up to ${limits.imageBytes / 1_000_000} MB.`}
            onMove={(placing) => choose({ ...pick, picture: pick.picture && { ...pick.picture, ...placing } })}
            onFile={(file) => void take(file)}
            onRemove={() => choose({ ...pick, picture: null })}
          />
          {problem && <Alert tone="danger" title={problem} />}
          {!pick.picture && <CoverPicker label="Without a picture, the cover is one of these" value={pick.cover} onValueChange={(cover) => choose({ ...pick, cover })} />}
          {published && <Text>Readers see the new cover as soon as you press Save changes.</Text>}
          <Row>
            <Button variant="primary" loading={saving} busyLabel="Saving" disabled={uploading} onClick={() => void save()}>
              {published ? "Save changes" : "Save cover"}
            </Button>
            <DoneNote text={done ? (published ? "Saved. Readers see the new cover now." : "Saved.") : undefined}>
              <TextLink href={back}>Back to the course</TextLink>
            </DoneNote>
          </Row>
        </Stack>
      </Split>
      <LeaveGuard
        ask={() => dirty}
        description="The cover you picked here isn't saved yet."
        beforeSignOut={async () => (dirty ? { description: "The cover you picked here isn't saved yet.", changes: false } : undefined)}
      />
    </Stack>
  );
}
