"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Breadcrumb } from "@patria/platform-kit/parts/breadcrumb";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { CourseSketch } from "@patria/platform-kit/parts/course-sketch";
import { CourseState } from "@patria/platform-kit/parts/course-state";
import { Desk } from "@patria/platform-kit/parts/desk";
import { DoneNote } from "@patria/platform-kit/parts/done-note";
import { FormBar } from "@patria/platform-kit/parts/form-bar";
import { Hold } from "@patria/platform-kit/parts/hold";
import { MovesBetweenPages } from "@patria/platform-kit/parts/moves-between-pages";
import { OutlineEditor, type OutlineChapter } from "@patria/platform-kit/parts/outline-editor";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { ProblemList } from "@patria/platform-kit/parts/problem-list";
import { SaveState } from "@patria/platform-kit/parts/save-state";
import { Section } from "@patria/platform-kit/parts/section";
import { Stack } from "@patria/platform-kit/parts/stack";
import { Text } from "@patria/platform-kit/parts/text";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { coursePath } from "@/address";
import { change } from "@/change";
import { focusSoon } from "@/focus";
import { limits } from "@/limits";
import { cleanLine } from "@/text";
import { forgetUnsaved, keepUnsaved } from "@/unsaved";
import type { Details, Topic } from "../fields";
import { coverKind } from "../../cover";
import { DetailFields, fieldIds } from "../fields";
import { FoundOffer } from "../found-offer";
import { LeaveGuard } from "../leave-guard";
import { useAskingAgain } from "../use-asking-again";
import { useSaving } from "../use-saving";
import { beforeReaders, deleteNo, leaving, needs, notAdded, publishNo, saidKey, saveWords, signingOutLoses, stillNeeds, takenOff, unpublishNo } from "../words";

type ServerChapter = { id: number; title: string; lessons: { id: number; title: string; empty: boolean }[] };
type Course = {
  id: number;
  /** A draft has no topic until its author picks one. */
  details: Omit<Details, "topicId"> & { topicId: number | null };
  outline: ServerChapter[];
  /** The author's own cover picture. Without one the default cover shows. */
  picture: { src: string; across: number; down: number; zoom: number } | null;
  revision: number;
  status: "draft" | "published" | "unpublished";
  takenOff: boolean;
};

/** The form. A key stays the same while its row is on screen; the number from the server is kept beside it. */
type Draft = { details: Details; chapters: OutlineChapter[] };
type Ids = Map<string, number>;
/** What goes to the server. A number learned after this was made is still sent, because it's looked up then. */
type Item = { key: string; title: string; id?: number };
type SentDetails = Omit<Details, "topicId"> & { topicId: number | null };
type Sent = { details: SentDetails; outline: (Item & { lessons: Item[] })[] };
type Saved = { revision: number; outline: { id: number; lessons: { id: number }[] }[] };

/** Which chapters are folded, by course. Kept while the tab is open, so an author who comes back from a lesson finds the list as it was. */
const foldedHere = new Map<number, string[]>();

const newKey = () => `new-${Math.random().toString(36).slice(2, 10)}`;

/** From the server, or from what this tab kept. `keys` has the ones in use, by `c` or `l` and the number. Numbers that aren't in `known` are dropped: those rows are new again. */
function fromSent(value: { details: SentDetails; outline: { id?: number; title: string; lessons: { id?: number; title: string }[] }[] }, known?: { chapters: Set<number>; lessons: Set<number> }, keys?: Map<string, string>) {
  const ids: Ids = new Map();
  const keyFor = (kind: "c" | "l", id: number | undefined) => {
    if (id === undefined || (known && !known[kind === "c" ? "chapters" : "lessons"].has(id))) return newKey();
    // A row that is on the page already keeps its key.
    const key = keys?.get(`${kind}${id}`) ?? `${kind}${id}`;
    ids.set(key, id);
    return key;
  };
  const chapters = value.outline.map((chapter) => ({
    key: keyFor("c", chapter.id),
    title: chapter.title,
    lessons: chapter.lessons.map((lesson) => ({ key: keyFor("l", lesson.id), title: lesson.title })),
  }));
  // On the page "no topic" is 0, and the server is told `null`.
  return { draft: { details: { ...value.details, topicId: value.details.topicId ?? 0 }, chapters }, ids };
}

function toSent({ details, chapters }: Draft, ids: Ids): Sent {
  const item = <Rest extends object>(key: string, title: string, rest: Rest) => ({
    key,
    title,
    ...rest,
    toJSON() {
      return { id: ids.get(key), title, ...rest };
    },
  });
  return { details: { ...details, topicId: details.topicId || null }, outline: chapters.map((chapter) => item(chapter.key, chapter.title, { lessons: chapter.lessons.map((lesson) => item(lesson.key, lesson.title, {})) })) };
}

/** The title each lesson has on the server, by number. */
const titlesOf = (outline: ServerChapter[]) => new Map(outline.flatMap((chapter) => chapter.lessons.map((lesson) => [lesson.id, lesson.title] as const)));

export function CourseForm({ memberId, author, course, topics }: { memberId: string; author: string; course: Course; topics: Topic[] }) {
  const router = useRouter();
  const path = `/api/my-courses/${course.id}`;
  const serverValue = (keys?: Map<string, string>) => {
    const { draft, ids } = fromSent(course, undefined, keys);
    return { draft, ids, sent: toSent(draft, ids) };
  };
  const [start] = useState(serverValue);
  const [draft, setDraft] = useState<Draft>(start.draft);
  const ids = useRef<Ids>(start.ids);
  /** Only so the page is drawn again when a number arrives. */
  const [numbers, setNumbers] = useState<Ids>(start.ids);
  const [savedTitles, setSavedTitles] = useState(() => titlesOf(course.outline));
  /** The last thing handed to the saver. */
  const latest = useRef<Sent>(start.sent);
  const published = course.status === "published";
  const [openedPublished] = useState(published);
  const [publishedHere, setPublishedHere] = useState(false);
  const [problem, setProblem] = useState<string>();
  /** Publish was pressed and the changes didn't get saved first. The bar says why for as long as that is so. */
  const [heldBack, setHeldBack] = useState(false);
  /** A chapter's or lesson's title is typed and not added to the outline yet. */
  const [half, setHalf] = useState(false);
  /** Where the focus goes once the page shows the course as published, or as not. */
  const next = useRef<string>(undefined);
  const [busy, setBusy] = useState<"publish" | "save">();
  const [askUnpublish, setAskUnpublish] = useState(false);
  /** What went well last, until something else happens. */
  const [done, setDone] = useState<keyof typeof answers>();
  /** Publish or Save changes was pressed while something was missing. */
  const [showMissing, setShowMissing] = useState(false);

  const [startFolded] = useState(() => foldedHere.get(course.id));
  const folded = useRef(startFolded ?? []);
  /** By number, because that is what a chapter still has on the next visit. A new one gets it when it is saved. */
  function rememberFolded() {
    foldedHere.set(course.id, folded.current.flatMap((key) => (ids.current.has(key) ? `c${ids.current.get(key)}` : [])));
  }

  const saving = useSaving<Sent, Saved>({
    memberId,
    path,
    current: start.sent,
    revision: course.revision,
    itself: !published,
    typing: half,
    onSaved: (value, result) => {
      setProblem(undefined);
      setHeldBack(false);
      const next = new Map(ids.current);
      const titles = new Map<number, string>();
      value.outline.forEach((chapter, i) => {
        next.set(chapter.key, result.outline[i]!.id);
        chapter.lessons.forEach((lesson, j) => {
          const id = result.outline[i]!.lessons[j]!.id;
          next.set(lesson.key, id);
          titles.set(id, cleanLine(lesson.title));
        });
      });
      // The same map stays, because what waits to be sent looks its numbers up in it.
      for (const [key, id] of next) ids.current.set(key, id);
      setNumbers(next);
      setSavedTitles(titles);
      rememberFolded();
      // Typed while this was on its way: keep it again, now with the numbers.
      if (latest.current !== value) keepUnsaved(memberId, path, { value: latest.current, revision: result.revision });
    },
  });
  const { state, saver, found } = saving;
  const unsaved = state.kind !== "saved";

  function edit(next: Draft) {
    const sent = toSent(next, ids.current);
    if (!saving.change(sent)) return;
    latest.current = sent;
    setDraft(next);
    setProblem(undefined);
    setHeldBack(false);
    setDone(undefined);
  }

  const askAgain = useAskingAgain({ saver, state, found: found !== undefined, published, typing: half, refusedAsPublished: saving.refusedAsPublished });

  useEffect(() => {
    if (!saver.startFrom(course.revision)) return;
    const keys = new Map<string, string>();
    const inUse = (kind: "c" | "l", key: string) => keys.set(`${kind}${ids.current.get(key)}`, key);
    for (const chapter of draft.chapters) {
      inUse("c", chapter.key);
      for (const lesson of chapter.lessons) inUse("l", lesson.key);
    }
    const next = serverValue(keys);
    ids.current.clear();
    for (const [key, id] of next.ids) ids.current.set(key, id);
    latest.current = toSent(next.draft, ids.current);
    setDraft(next.draft);
    setNumbers(next.ids);
    setSavedTitles(titlesOf(course.outline));
  }, [course.revision, saver]); // eslint-disable-line react-hooks/exhaustive-deps
  // They turned out to be saved after all.
  useEffect(() => {
    if (found && JSON.stringify(found.value) === JSON.stringify(serverValue().sent)) saving.settled();
  }, [course, found?.value]); // eslint-disable-line react-hooks/exhaustive-deps

  function takeBack() {
    const known = { chapters: new Set(course.outline.map(({ id }) => id)), lessons: new Set(titlesOf(course.outline).keys()) };
    // Also the ones saved on this page since it was opened.
    for (const [key, id] of ids.current) (key.startsWith("c") ? known.chapters : known.lessons).add(id);
    // Kept by a page from before the site knew these two: then the course's own stay.
    const { outcomes, prerequisites } = course.details;
    const next = fromSent({ ...found!.value, details: Object.assign({ outcomes, prerequisites }, found!.value.details) }, known);
    for (const [key, id] of next.ids) ids.current.set(key, id);
    setNumbers(new Map(ids.current));
    // The cover is changed on a page of its own: older changes don't bring an older one back.
    next.draft.details.cover = course.details.cover;
    saving.settled();
    edit(next.draft);
    focusFirstField();
  }

  function throwAway() {
    saving.settled();
    focusFirstField();
  }

  const focusFirstField = () => focusSoon(() => document.querySelector<HTMLElement>("main input:not([type=hidden]):not([aria-hidden])"));
  useEffect(() => {
    const where = next.current;
    if (!where) return;
    next.current = undefined;
    focusSoon(() => document.querySelector<HTMLElement>(where));
  }, [course.status]);

  /** Says what is missing instead of doing anything. */
  function notReady() {
    setProblem(undefined);
    setHeldBack(false);
    setDone(undefined);
    if (!lacking.length) return false;
    setShowMissing(true);
    focusSoon(() => document.querySelector<HTMLElement>("[data-problems]"));
    return true;
  }

  async function publishNow() {
    if (notReady()) return;
    setBusy("publish");
    setProblem(undefined);
    setHeldBack(false);
    if (!(await saving.saveAll())) {
      setBusy(undefined);
      return setHeldBack(true);
    }
    setPublishedHere(true);
    next.current = '[data-form-bar] a[href^="/courses/"]';
    const answer = await change("PUT", `${path}/published`);
    setBusy(undefined);
    if (!answer.ok) {
      setPublishedHere(false);
      next.current = undefined;
      setProblem(publishNo(answer.why, missing));
      // Only these change what the page shows. Signed out, asking again would leave it.
      if (answer.why !== "taken-off") return;
    } else setDone("published");
    askAgain();
  }

  async function saveChanges() {
    if (notReady()) return;
    setBusy("save");
    await saver.saveNow();
    setBusy(undefined);
    if (!saver.unsaved) setDone("saved");
    askAgain();
  }

  async function unpublishNow() {
    setProblem(undefined);
    setDone(undefined);
    const answer = await change("DELETE", `${path}/published`);
    if (!answer.ok) return setProblem(unpublishNo(answer.why));
    setPublishedHere(false);
    setDone("unpublished");
    // The Publish button, the last one in the bar.
    next.current = "[data-form-bar] button:last-child";
    router.refresh();
  }

  async function remove() {
    setProblem(undefined);
    const answer = await change("DELETE", path);
    if (!answer.ok && answer.why !== "gone") return setProblem(deleteNo(answer.why));
    saver.stop();
    forgetUnsaved(memberId, path);
    try {
      sessionStorage.setItem(saidKey, `Deleted “${name}”.`);
    } catch {}
    router.push("/my-courses");
    router.refresh();
  }

  const { details } = draft;
  // These two stay the same while the details are typed, so the outline isn't drawn again for each letter.
  const latestEdit = useRef((_: OutlineChapter[]) => {});
  useLayoutEffect(() => {
    latestEdit.current = (next) => edit({ details, chapters: next.map(plain) });
  });
  const changeChapters = useCallback((next: OutlineChapter[]) => latestEdit.current(next), []);
  const name = cleanLine(details.title) || "this course";
  const chapters = useMemo(() => {
    const empties = new Map(course.outline.flatMap((chapter) => chapter.lessons.map((lesson) => [lesson.id, lesson.empty] as const)));
    return draft.chapters.map((chapter) => ({
      ...chapter,
      lessons: chapter.lessons.map((lesson) => {
        const id = numbers.get(lesson.key);
        // Its page shows the title, so it has to be the saved one.
        const linked = id !== undefined && savedTitles.get(id) === cleanLine(lesson.title);
        const empty = id === undefined ? true : (empties.get(id) ?? true);
        return { ...lesson, href: linked ? `/my-courses/${course.id}/${id}` : undefined, empty, note: empty ? "Empty, readers don't see it" : undefined };
      }),
    }));
  }, [draft.chapters, numbers, savedTitles, course.outline, course.id]);
  const keepFolded = useCallback((keys: string[]) => {
    folded.current = keys;
    rememberFolded();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const written = chapters.some((chapter) => chapter.lessons.some((lesson) => !lesson.empty));
  const lessons = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  const titleMissing = !cleanLine(details.title);
  const lacks = { title: titleMissing, description: !cleanLine(details.description), topic: !details.topicId, lesson: !written };
  const missing = stillNeeds(lacks);
  const field = (id: string) => () => document.getElementById(id);
  const finds: Record<keyof typeof beforeReaders, () => HTMLElement | null> = {
    title: field(fieldIds.title),
    description: field(fieldIds.description),
    topic: field(fieldIds.topic),
    // The first empty lesson's "Write", or else where a lesson or a chapter is added. A folded one can't be seen.
    lesson: () => [...document.querySelectorAll<HTMLElement>("[data-write], [data-add-lesson] input, [data-add-chapter] input")].find((each) => each.offsetParent !== null) ?? null,
  };
  const lacking = (Object.keys(beforeReaders) as (keyof typeof beforeReaders)[]).filter((what) => lacks[what]).map((what) => ({ text: beforeReaders[what], find: finds[what] }));
  // Once everything is there, the list is gone until the button is pressed again.
  useEffect(() => {
    if (showMissing && !lacking.length) setShowMissing(false);
  }, [showMissing, lacking.length]);
  const words = saveWords(state, "course", published, published && !openedPublished && !publishedHere && unsaved);
  // Never "Saved" while a title waits to be added.
  const line = half && words.kind === "saved" ? { kind: "unsaved" as const, text: notAdded } : words;
  const refusal = problem ?? (heldBack && unsaved ? `Not published. ${words.text}` : undefined);
  const gone = state.kind === "problem" && state.why === "gone";
  const retry = (state.kind === "retrying" || (state.kind === "problem" && !state.final && !published)) ? () => void saver.saveNow() : undefined;
  /** Changes that leaving the page would not save. */
  const stuck = published || state.kind === "problem";

  async function beforeSignOut() {
    if (saver.unsaved && !stuck) await saving.saveAll("itself");
    if (saver.unsaved || found) return { description: signingOutLoses(published), changes: true };
    if (half) return { description: `${notAdded} Signing out throws it away.`, changes: false };
  }
  const stopped = state.kind === "problem" && state.final;
  const at = course.takenOff ? "taken-off" : course.status;

  const readers = coursePath({ id: course.id, title: details.title });

  return (
    <Stack gap="lg">
      <MovesBetweenPages name={`my-${course.id}`}>
        <PageHeader
          above={<Breadcrumb items={[{ label: "My courses", href: "/my-courses" }, { label: cleanLine(details.title) || "Course without a title" }]} />}
          title={cleanLine(details.title) || "Course without a title"}
          meta={
            <>
              <CourseState state={at} />
              {published ? "Anyone can read it." : course.status === "draft" && !course.takenOff ? "Only you can see it." : "Readers can't open it."}
              {published && <TextLink alone href={readers}>See what readers see</TextLink>}
            </>
          }
        />
      </MovesBetweenPages>
      {course.takenOff && <Alert tone="danger" title={takenOff} />}
      {found && <FoundOffer older={found.older} cost="Chapters and lessons added since then are deleted." onUse={takeBack} onThrowAway={throwAway} />}
      <Hold when={found !== undefined}>
        <Desk
          outline={
            <Section title="Chapters and lessons" description={`${count(chapters.length, "chapter")}, ${count(lessons, "lesson")}`}>
              <OutlineEditor chapters={chapters} onChange={changeChapters} maxTitle={limits.title} maxChapters={limits.chaptersPerCourse} maxLessons={limits.lessonsPerCourse} newKey={newKey} onHalfTyped={setHalf} startAtChapter startFolded={startFolded} onFold={keepFolded} />
            </Section>
          }
          about={
            <Section title="About the course">
              <DetailFields value={details} onChange={(next) => edit({ details: next, chapters: draft.chapters })} topics={topics} errors={{ title: titleMissing ? needs.title : undefined }} />
              <Stack gap="sm">
                <Text size="sm">Cover</Text>
                <CourseSketch
                  title={cleanLine(details.title) || "Your course"}
                  description={cleanLine(details.description)}
                  author={author}
                  lessonCount={chapters.reduce((sum, chapter) => sum + chapter.lessons.filter((lesson) => !lesson.empty).length, 0)}
                  cover={coverKind(course.details.cover)}
                  picture={course.picture ?? undefined}
                />
                <TextLink alone href={`/my-courses/${course.id}/cover`}>Change the cover</TextLink>
              </Stack>
            </Section>
          }
          bar={
            <FormBar
              beside
              notes={
                <>
                  {showMissing && lacking.length > 0 && <ProblemList title={published ? "Before these changes can go live" : "Before you can publish"} items={lacking} />}
                  <DoneNote text={done && answers[done]}>
                    {done !== "unpublished" && <TextLink alone href={readers}>See what readers see</TextLink>}
                    <TextLink href="/my-courses">Back to my courses</TextLink>
                  </DoneNote>
                </>
              }
            >
              {/* What a button was told is said here, where the button is. */}
              {refusal ? (
                <SaveState state="problem" onRetry={retry}>
                  {refusal}
                </SaveState>
              ) : (
                <SaveState state={line.kind} byButton={published} onRetry={retry}>
                  {line.text}
                </SaveState>
              )}
              {state.kind === "problem" && state.why === "signed-out" && (
                <ButtonLink href="/sign-in" newTab>
                  Sign in in a new tab
                </ButtonLink>
              )}
              {stopped && !gone && <Button onClick={() => window.location.reload()}>Reload</Button>}
              {gone && <ButtonLink href="/my-courses">Go to My courses</ButtonLink>}
              {published ? (
                <>
                  <Button variant="primary" loading={busy === "save"} busyLabel="Saving" disabled={stopped} onClick={() => void saveChanges()}>
                    Save changes
                  </Button>
                  <Button onClick={() => setAskUnpublish(true)}>Unpublish</Button>
                </>
              ) : (
                !course.takenOff && (
                  // While no lesson has text, writing one is the page's main thing.
                  <Button variant={written ? "primary" : "outline"} loading={busy === "publish"} busyLabel="Publishing" disabled={stopped} onClick={() => void publishNow()}>
                    Publish
                  </Button>
                )
              )}
            </FormBar>
          }
          foot={
            <ConfirmDialog
              trigger={{ label: "Delete course", variant: "destructive" }}
              title={`Delete “${name}”?`}
              description="The course, its chapters and all its lessons are deleted. This can't be undone."
              confirmLabel="Delete course"
              busyLabel="Deleting"
              tone="danger"
              onConfirm={remove}
            />
          }
        />
      </Hold>
      <ConfirmDialog
        open={askUnpublish}
        onOpenChange={setAskUnpublish}
        title={`Unpublish “${name}”?`}
        description="It leaves the catalog, and readers can't open it any more. You can publish it again later."
        confirmLabel="Unpublish"
        busyLabel="Unpublishing"
        onConfirm={unpublishNow}
      />
      <LeaveGuard
        ask={() => (saver.unsaved && stuck) || half}
        description={unsaved && stuck ? [leaving(published), half && notAdded].filter(Boolean).join(" ") : `${notAdded} Leaving throws it away.`}
        beforeSignOut={beforeSignOut}
      />
    </Stack>
  );
}

const answers = {
  published: "Published. It is on the catalog now.",
  saved: "Saved. Readers see your changes now.",
  unpublished: "Unpublished. Readers can't open it any more.",
};
const count = (amount: number, one: string) => `${amount} ${amount === 1 ? one : `${one}s`}`;

/** What the outline editor gives back, without what the page adds for showing it. */
const plain = ({ key, title, lessons }: OutlineChapter): OutlineChapter => ({ key, title, lessons: lessons.map((lesson) => ({ key: lesson.key, title: lesson.title })) });
