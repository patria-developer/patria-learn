"use client";

import { Badge } from "@patria/platform-kit/parts/badge";
import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { Hold } from "@patria/platform-kit/parts/hold";
import { LessonEditor } from "@patria/platform-kit/parts/lesson-editor";
import { NameForm } from "@patria/platform-kit/parts/name-form";
import { Row } from "@patria/platform-kit/parts/row";
import { SaveState } from "@patria/platform-kit/parts/save-state";
import { Stack } from "@patria/platform-kit/parts/stack";
import { Text } from "@patria/platform-kit/parts/text";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { TitleInput } from "@patria/platform-kit/parts/title-input";
import { TypingHelp } from "@patria/platform-kit/parts/typing-help";
import { WritingLayout } from "@patria/platform-kit/parts/writing-layout";
import { WritingOutline } from "@patria/platform-kit/parts/writing-outline";
import { useCallback, useEffect, useRef, useState } from "react";
import { imagePath, lessonPath } from "@/address";
import { fileEndings } from "@/file-kinds";
import { focusSoon } from "@/focus";
import { isVisible, referenceOf, safeLink, videoIdFrom } from "@/lesson-json";
import { limits } from "@/limits";
import { misleads } from "@/link-words";
import { cleanLine } from "@/text";
import { findUnsaved } from "@/unsaved";
import { uploadFile } from "@/upload-file";
import { uploadImage } from "@/upload-image";
import { FoundOffer } from "../../found-offer";
import { LeaveGuard } from "../../leave-guard";
import { useAskingAgain } from "../../use-asking-again";
import { savedEvent, useSaving } from "../../use-saving";
import { leaving, saveWords, signingOutLoses } from "../../words";
import { useAddLesson, type Course, type Place } from "./add-lesson";

type Value = { title: string; body: unknown };
type Props = { memberId: string; course: Course; lesson: { id: number; title: string; body: unknown; revision: number } };

/** What can be typed in the text. Each was tried in the editor. */
const typing = [
  { keys: ["/"], does: "On an empty line: a heading, a list, code, a picture, a YouTube video, a file, a card that leads to another site or a callout." },
  { keys: ["-", "Space"], does: "A list with dots." },
  { keys: ["1.", "Space"], does: "A numbered list." },
  { keys: ["Ctrl", "Enter"], does: "Leaves a code block and starts a new line under it." },
  { keys: ["Ctrl", "B", "I", "E", "K"], does: "Bold, italic, code and a link." },
];

/** The database gives the parts of a lesson back in another order than the editor. Sorted, the two can be compared. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted((value as Record<string, unknown>)[key])]));
}

export function LessonForm({ memberId, course, lesson }: Props) {
  const courseApi = `/api/my-courses/${course.id}`;
  const path = `${courseApi}/${lesson.id}`;
  const serverValue = (): Value => ({ title: lesson.title, body: sorted(lesson.body) });
  const [start] = useState(serverValue);
  const [title, setTitle] = useState(start.title);
  /** What the editor starts from. It's made again when `round` changes. */
  const [opened, setOpened] = useState({ body: start.body, round: 0 });
  const body = useRef(start.body);
  const [empty, setEmpty] = useState(() => !isVisible(start.body));
  const takeBody = (value: unknown) => {
    body.current = value;
    setEmpty(!isVisible(value));
  };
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
    takeBody(value.body);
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

  const focusTitle = () => focusSoon(() => document.querySelector<HTMLElement>('main textarea[aria-label="Lesson title"]'));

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

  // Changes of the course's page that this tab still keeps: readers of a published course don't have them yet.
  const [courseWaits, setCourseWaits] = useState(false);
  useEffect(() => {
    const look = () => setCourseWaits(findUnsaved(memberId, courseApi) !== undefined);
    look();
    addEventListener(savedEvent, look);
    document.addEventListener("visibilitychange", look);
    return () => {
      removeEventListener(savedEvent, look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [memberId, courseApi]);

  const all = course.outline.flatMap((chapter) => chapter.lessons.map((each) => ({ ...each, chapter })));
  const index = all.findIndex((each) => each.id === lesson.id);
  const current = all[index];
  const next = all[index + 1];
  const adding = useAddLesson(
    course,
    () => saving.saveAll("itself"),
    () => published && saver.unsaved,
  );
  /** Which "Add" was pressed: its field for the title shows. */
  const [place, setPlace] = useState<Place & { from: "outline" | "end" }>();
  const openAdd = (chosen: NonNullable<typeof place>) => {
    adding.clear();
    setPlace(chosen);
  };
  const closeAdd = () => {
    const from = place?.from;
    setPlace(undefined);
    adding.clear();
    focusSoon(() => [...document.querySelectorAll<HTMLElement>(from === "end" ? "[data-form-bar] button" : "main nav button")].find((button) => button.textContent === (from === "end" ? "Add the next lesson" : "Add a lesson")));
  };
  const addForm = place && (
    <NameForm
      label={place.from === "end" ? "Title of the next lesson" : "Title of the new lesson"}
      submitLabel="Add the lesson"
      autoFocus
      busy={adding.busy}
      error={adding.problem}
      onCancel={closeAdd}
      onSubmit={async (wanted) => {
        await adding.add(place, wanted);
        return false;
      }}
    />
  );
  const href = (id: number) => `${courseHref}/${id}`;

  async function beforeSignOut() {
    if (saver.unsaved && !stuck) await saving.saveAll("itself");
    if (saver.unsaved || found) return { description: signingOutLoses(published), changes: true };
  }

  const primary = published && !cantEdit ? "outline" : "primary";
  const label = course.takenOff ? "Taken off" : { draft: "Draft", published: "Published", unpublished: "Unpublished" }[course.status];
  return (
    <>
      <WritingLayout
        name="my-lesson"
        title={name}
        outline={
          <WritingOutline
            courseTitle={course.title}
            courseHref={courseHref}
            state={<Badge tone={published ? "primary" : course.takenOff ? "danger" : "muted"}>{label}</Badge>}
            chapters={course.outline.map((chapter) => ({
              id: chapter.id,
              title: chapter.title,
              lessons: chapter.lessons.map((each) =>
                each.id === lesson.id ? { id: each.id, title: name, href: href(each.id), current: true, empty } : { id: each.id, title: each.title, href: href(each.id), empty: each.empty },
              ),
            }))}
            onAddLesson={found ? undefined : (chapter) => openAdd({ from: "outline", chapter: Number(chapter) })}
            adding={place?.from === "outline" ? { chapter: place.chapter, form: addForm } : undefined}
          />
        }
        help={<TypingHelp items={typing}>A picture or a file can also be dropped on the text.</TypingHelp>}
        end={
          <Hold when={found !== undefined && !cantEdit}>
            <Stack gap="sm" align="start">
              {cantEdit ? <SaveState state="problem">Nothing on this page can be saved.</SaveState> : <SaveState state={line.kind} byButton={published} onRetry={(state.kind === "retrying" || (state.kind === "problem" && !state.final && !published)) ? () => void saver.saveNow() : undefined}>{line.text}</SaveState>}
              {published && courseWaits && (
                <Text size="sm" tone="muted">
                  Readers don't see this change yet. Press “Save changes” on the course.
                </Text>
              )}
              <Row>
                {state.kind === "problem" && state.why === "signed-out" && (
                  <ButtonLink href="/sign-in" newTab>
                    Sign in in a new tab
                  </ButtonLink>
                )}
                {stopped && !gone && <Button onClick={() => window.location.reload()}>Reload</Button>}
                {gone && <ButtonLink href="/my-courses">Go to My courses</ButtonLink>}
                {published && !cantEdit && (
                  <Button variant="primary" loading={busy} busyLabel="Saving" disabled={stopped} onClick={() => void saveChanges()}>
                    Save changes
                  </Button>
                )}
                {next ? (
                  <ButtonLink href={href(next.id)} variant={primary} iconEnd="arrow-right">
                    Next lesson
                  </ButtonLink>
                ) : (
                  current &&
                  !gone &&
                  place?.from !== "end" && (
                    <Button variant={primary} onClick={() => openAdd({ from: "end", chapter: current.chapter.id, after: current.id })}>
                      Add the next lesson
                    </Button>
                  )
                )}
              </Row>
              {place?.from === "end" && addForm}
              <Row gap="md">
                {published &&
                  (current?.empty ? (
                    <Text size="sm" tone="muted">
                      Readers don't get an empty lesson.
                    </Text>
                  ) : (
                    <TextLink alone href={lessonPath(course, lesson)}>See what readers see</TextLink>
                  ))}
                <TextLink alone href={courseHref}>Back to the course</TextLink>
              </Row>
            </Stack>
          </Hold>
        }
      >
        <Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: course.title, href: courseHref }, { label: name }]} />
        {found && !cantEdit && <FoundOffer older={found.older} onUse={takeBack} onThrowAway={throwAway} />}
        <Hold when={found !== undefined && !cantEdit}>
          <LessonEditor
            key={opened.round}
            body={opened.body}
            // The next thing to do with an empty lesson is to write it. Not once something was put back into the page.
            autoFocus={opened.round === 0 && !isVisible(opened.body)}
            label="Text of the lesson"
            placeholder="Write the lesson. Type / for a heading, code, a picture, a video, a file or a callout."
            above={
              <TitleInput
                label="Lesson title"
                value={title}
                maxLength={limits.title}
                readOnly={cantEdit}
                error={cleanLine(title) ? undefined : "Give the lesson a title. Readers find the lesson by it."}
                help={cantEdit ? "To rename this lesson, use the list of lessons on the course page." : undefined}
                under={current && `Lesson ${index + 1} of ${all.length}`}
                within={current?.chapter.title}
                onValueChange={(next) => {
                  if (edit({ title: next, body: body.current })) setTitle(next);
                }}
                onNext={() => document.querySelector<HTMLElement>('main [contenteditable="true"]')?.focus()}
              />
            }
            onChange={(next) => {
              takeBody(sorted(next));
              edit({ title, body: body.current });
            }}
            onUpload={uploadImage}
            imageSrc={imagePath}
            onUploadFile={uploadFile}
            fileTypes={fileEndings}
            maxFileName={limits.title}
            maxFileBytes={limits.fileBytes}
            safeLink={safeLink}
            namesAnotherSite={misleads}
            videoIdFrom={videoIdFrom}
            maxCaption={limits.caption}
            referenceOf={referenceOf}
            maxReference={{ title: limits.title, description: limits.description }}
            onCantEdit={onCantEdit}
          />
        </Hold>
      </WritingLayout>
      <LeaveGuard
        ask={() => saver.unsaved && stuck}
        description={leaving(published)}
        beforeSignOut={beforeSignOut}
      />
    </>
  );
}
