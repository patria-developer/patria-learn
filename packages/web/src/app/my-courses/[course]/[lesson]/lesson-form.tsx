"use client";

import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { Field } from "@patria/platform-kit/parts/field";
import { FormBar } from "@patria/platform-kit/parts/form-bar";
import { Hold } from "@patria/platform-kit/parts/hold";
import { Input } from "@patria/platform-kit/parts/input";
import { LessonEditor } from "@patria/platform-kit/parts/lesson-editor";
import { LessonNav } from "@patria/platform-kit/parts/lesson-nav";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { SaveState } from "@patria/platform-kit/parts/save-state";
import { Stack } from "@patria/platform-kit/parts/stack";
import { useCallback, useEffect, useRef, useState } from "react";
import { imagePath } from "@/address";
import { focusSoon } from "@/focus";
import { safeLink, videoIdFrom } from "@/lesson-json";
import { limits } from "@/limits";
import { misleads } from "@/link-words";
import { cleanLine } from "@/text";
import { uploadImage } from "@/upload-image";
import { FoundOffer } from "../../found-offer";
import { LeaveGuard } from "../../leave-guard";
import { useAskingAgain } from "../../use-asking-again";
import { useSaving } from "../../use-saving";
import { leaving, needs, saveWords, signingOutLoses } from "../../words";

type Value = { title: string; body: unknown };
type Nav = { title: string; href: string };
type Props = {
  memberId: string;
  course: { id: number; title: string; status: "draft" | "published" | "unpublished" };
  lesson: { id: number; title: string; body: unknown; revision: number };
  eyebrow?: string;
  chapter?: string;
  previous?: Nav;
  next?: Nav;
};

/** The database gives the parts of a lesson back in another order than the editor. Sorted, the two can be compared. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted((value as Record<string, unknown>)[key])]));
}

export function LessonForm({ memberId, course, lesson, eyebrow, chapter, previous, next }: Props) {
  const path = `/api/my-courses/${course.id}/${lesson.id}`;
  const serverValue = (): Value => ({ title: lesson.title, body: sorted(lesson.body) });
  const [start] = useState(serverValue);
  const [title, setTitle] = useState(start.title);
  /** What the editor starts from. It's made again when `round` changes. */
  const [opened, setOpened] = useState({ body: start.body, round: 0 });
  const body = useRef(start.body);
  const [cantEdit, setCantEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const published = course.status === "published";
  const [openedPublished] = useState(published);
  const [savedByHand, setSavedByHand] = useState(false);

  const saving = useSaving<Value>({ memberId, path, current: start, revision: lesson.revision, itself: !published });
  const { state, saver, found } = saving;

  const edit = (value: Value) => saving.change(value);
  const show = (value: Value) => {
    setTitle(value.title);
    body.current = value.body;
    setOpened(({ round }) => ({ body: value.body, round: round + 1 }));
  };

  const askAgain = useAskingAgain({ saver, state, found: found !== undefined, published, refusedAsPublished: saving.refusedAsPublished });

  useEffect(() => {
    if (saver.startFrom(lesson.revision)) show(serverValue());
  }, [lesson.revision, saver]); // eslint-disable-line react-hooks/exhaustive-deps
  // They turned out to be saved after all.
  useEffect(() => {
    if (found && JSON.stringify(found.value) === JSON.stringify(serverValue())) saving.settled();
  }, [lesson, found?.value]); // eslint-disable-line react-hooks/exhaustive-deps

  function takeBack() {
    const value = found!.value;
    saving.settled();
    show(value);
    edit(value);
    focusTitle();
  }

  function throwAway() {
    saving.settled();
    focusTitle();
  }

  const focusTitle = () => focusSoon(() => document.querySelector<HTMLElement>("main input:not([type=hidden])"));

  async function saveChanges() {
    setBusy(true);
    setSavedByHand(true);
    await saver.saveNow();
    setBusy(false);
    askAgain();
  }

  const onCantEdit = useCallback(() => setCantEdit(true), []);
  const courseHref = `/my-courses/${course.id}`;
  const name = cleanLine(title) || "Lesson without a title";
  const line = saveWords(state, "lesson", published, published && !openedPublished && !savedByHand && state.kind !== "saved");
  const stopped = state.kind === "problem" && state.final;
  const gone = state.kind === "problem" && state.why === "gone";
  /** Changes that leaving the page would not save. */
  const stuck = published || state.kind === "problem";

  async function beforeSignOut() {
    if (saver.unsaved && !stuck) await saving.saveAll("itself");
    if (saver.unsaved || found) return { description: signingOutLoses(published), changes: true };
  }

  return (
    <Stack gap="lg">
      <PageHeader
        above={<Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: course.title, href: courseHref }, { label: name }]} />}
        eyebrow={eyebrow}
        within={chapter}
        title={name}
      />
      {found && !cantEdit && <FoundOffer older={found.older} onUse={takeBack} onThrowAway={throwAway} />}
      <Hold when={found !== undefined && !cantEdit}>
        <Field label="Lesson title" error={cleanLine(title) ? undefined : needs.title} help={cantEdit ? "To rename this lesson, use the list of lessons on the course page." : undefined}>
          <Input
            value={title}
            maxLength={limits.title}
            readOnly={cantEdit}
            autoComplete="off"
            onValueChange={(next) => {
              if (edit({ title: next, body: body.current })) setTitle(next);
            }}
          />
        </Field>
        <LessonEditor
          key={opened.round}
          body={opened.body}
          label="Text of the lesson"
          onChange={(next) => {
            body.current = sorted(next);
            edit({ title, body: body.current });
          }}
          onUpload={uploadImage}
          imageSrc={imagePath}
          safeLink={safeLink}
          namesAnotherSite={misleads}
          videoIdFrom={videoIdFrom}
          maxCaption={limits.caption}
          onCantEdit={onCantEdit}
        />
        <FormBar>
          {cantEdit ? <SaveState state="problem">Nothing on this page can be saved.</SaveState> : <SaveState state={line.kind} byButton={published}>{line.text}</SaveState>}
          {state.kind === "problem" && state.why === "signed-out" && (
            <ButtonLink href="/sign-in" newTab>
              Sign in in a new tab
            </ButtonLink>
          )}
          {(state.kind === "retrying" || (state.kind === "problem" && !state.final && !published)) && <Button onClick={() => void saver.saveNow()}>Try again</Button>}
          {stopped && !gone && <Button onClick={() => window.location.reload()}>Reload</Button>}
          {gone && <ButtonLink href="/my-courses">Go to My courses</ButtonLink>}
          <ButtonLink href={courseHref} icon="arrow-left">
            Back to the course
          </ButtonLink>
          {published && !cantEdit && (
            <Button variant="primary" loading={busy} disabled={stopped} onClick={() => void saveChanges()}>
              Save changes
            </Button>
          )}
        </FormBar>
      </Hold>
      {(previous || next) && <LessonNav quiet previous={previous} next={next} />}
      <LeaveGuard
        ask={() => saver.unsaved && stuck}
        description={leaving(published)}
        beforeSignOut={beforeSignOut}
      />
    </Stack>
  );
}
