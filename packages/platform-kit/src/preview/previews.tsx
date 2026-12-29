"use client";

/**
 * One preview per part, keyed by the part's file name. A test fails when a part has none.
 * Each one is drawn twice on the kit page, once per mode, so ids and landmark names must differ.
 */
import { Fragment, lazy, Suspense, useId, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useForcedMode } from "#lib/mode";
import { Alert } from "#parts/alert";
import { Answer } from "#parts/answer";
import { BackButton } from "#parts/back-button";
import { Avatar } from "#parts/avatar";
import { Badge } from "#parts/badge";
import { Breadcrumb } from "#parts/breadcrumb";
import { Button, ButtonLink, IconButton } from "#parts/button";
import { Callout } from "#parts/callout";
import { Card } from "#parts/card";
import { CheckGroup } from "#parts/check-group";
import { CodeBlock, InlineCode } from "#parts/code-block";
import { ConfirmDialog } from "#parts/confirm-dialog";
import { CourseCard } from "#parts/course-card";
import { CourseCover, coverKinds } from "#parts/course-cover";
import { CourseGrid } from "#parts/course-grid";
import { CourseHeader } from "#parts/course-header";
import { CourseLayout } from "#parts/course-layout";
import { CourseOutline } from "#parts/course-outline";
import { CoverPicker } from "#parts/cover-picker";
import { Form } from "#parts/form";
import { FormBar } from "#parts/form-bar";
import { Hold } from "#parts/hold";
import { NoteRows } from "#parts/note-rows";
import { OutlineEditor, type OutlineChapter } from "#parts/outline-editor";
import { SaveState } from "#parts/save-state";
import type { CoverKind } from "#lib/covers";
import { Dialog } from "#parts/dialog";
import { ApplicationRows } from "#parts/application-rows";
import { ApplicationText } from "#parts/application-text";
import { MyCourseRows } from "#parts/my-course-rows";
import { CourseSketch, CourseSketchRow } from "#parts/course-sketch";
import { CoverFrame, type Placing } from "#parts/cover-frame";
import { CourseState } from "#parts/course-state";
import { CoverMark } from "#parts/cover-mark";
import { Desk } from "#parts/desk";
import { DoneNote } from "#parts/done-note";
import { Invitation } from "#parts/invitation";
import { MovesBetweenPages } from "#parts/moves-between-pages";
import { ProblemList } from "#parts/problem-list";
import { Field } from "#parts/field";
import { FilterBar } from "#parts/filter-bar";
import { FrontTable } from "#parts/front-table";
import { ReadButton, ReadingBlock } from "#parts/last-read";
import { PickMenu } from "#parts/pick-menu";
import { HiddenTitle, NothingFound, ResultsHeader } from "#parts/results";
import { Invite, Shelf, Shelves } from "#parts/shelf";
import { ViewSwitch } from "#parts/view-switch";
import { GoogleButton } from "#parts/google-button";
import { GoogleKeeps } from "#parts/google-keeps";
import { HeaderSearch } from "#parts/header-search";
import { Heading } from "#parts/heading";
import { Emphasis, LineBreak, Strong } from "#parts/inline-text";
import { Input } from "#parts/input";
import { ItemList } from "#parts/item-list";
import { NameForm } from "#parts/name-form";
import { BulletList, LessonBody } from "#parts/lesson-body";
import { LessonFile } from "#parts/lesson-file";
import { LessonImage } from "#parts/lesson-image";
import { LessonAside } from "#parts/lesson-aside";
import { LessonHeader } from "#parts/lesson-header";
import { LessonList } from "#parts/lesson-list";
import { LessonSearch, NoLessonFound } from "#parts/lesson-search";
import { MoreCourses } from "#parts/more-courses";
import { StartReading } from "#parts/start-reading";
import { CourseEnd, LessonNav } from "#parts/lesson-nav";
import { LessonTools } from "#parts/lesson-tools";
import { Logo } from "#parts/logo";
import { Menu } from "#parts/menu";
import { MentorCard } from "#parts/mentor-card";
import { MentorGrid } from "#parts/mentor-grid";
import { MentorHeader } from "#parts/mentor-header";
import { MentorState } from "#parts/mentor-state";
import { ModeScope } from "#parts/mode-scope";
import { ModeSwitch } from "#parts/mode-switch";
import { Page } from "#parts/page";
import { PageHeader } from "#parts/page-header";
import { Pagination } from "#parts/pagination";
import { QuickFilter } from "#parts/quick-filter";
import { RadioGroup } from "#parts/radio-group";
import { Row } from "#parts/row";
import { SearchBox } from "#parts/search-box";
import { Section } from "#parts/section";
import { Select } from "#parts/select";
import { SessionState } from "#parts/session-state";
import { SidebarLayout } from "#parts/sidebar-layout";
import { SignInDoor } from "#parts/sign-in-door";
import { SignInPanel } from "#parts/sign-in-panel";
import { SiteFooter } from "#parts/site-footer";
import { Split } from "#parts/split";
import { SharePicture } from "#parts/share-picture";
import { SiteHeader } from "#parts/site-header";
import { Skeleton } from "#parts/skeleton";
import { SkipLink } from "#parts/skip-link";
import { Stack } from "#parts/stack";
import { StateMessage } from "#parts/state-message";
import { Table } from "#parts/table";
import { Text } from "#parts/text";
import { TextLink } from "#parts/text-link";
import { Textarea } from "#parts/textarea";
import { Toaster, useToast } from "#parts/toast";
import { Video } from "#parts/video";
import { AdminDesk, DeskSection } from "#parts/admin-desk";
import { AdminFind } from "#parts/admin-find";
import { AnswerLine, Answers, useAnswer } from "#parts/answer-line";
import { CourseRows } from "#parts/course-rows";
import { Moving } from "#parts/moving";
import { TopicRows } from "#parts/topic-rows";
import { TitleInput } from "#parts/title-input";
import { TypingHelp } from "#parts/typing-help";
import { WritingLayout } from "#parts/writing-layout";
import { WritingOutline } from "#parts/writing-outline";

const SITE = "Patria Learn";
const HERE = "#top";
// The last word is 80 letters with nowhere to break, to show that no part makes a page too wide.
const LONG = `Working with other people on GitHub without overwriting each other's work ${"unbreakable".repeat(8).slice(0, 80)}`;
const PICTURE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='silver'/%3E%3Ccircle cx='20' cy='16' r='8' fill='dimgray'/%3E%3Cpath d='M4 40a16 14 0 0 1 32 0z' fill='dimgray'/%3E%3C/svg%3E";

const topicOptions = [
  { value: "frontend", label: "Frontend" },
  { value: "backend", label: "Backend" },
  { value: "mobile", label: "Mobile" },
  { value: "ui-ux", label: "UI/UX" },
  { value: "data", label: "Data", disabled: true },
];

const topicChoices = ["All", "Frontend", "Backend", "Mobile", "UI/UX", "English for work", LONG].map((label, index) => ({ label, href: `#topic-${index}`, count: index ? index * 7 : 147, current: index === 0 }));
const levelChoices = ["All levels", "Beginner", "Intermediate", "Advanced"].map((label, index) => ({ label, href: `#level-${index}`, count: 12 - index * 3, current: index === 0 }));
const manyChoices = Array.from({ length: 40 }, (_, index) => ({ label: index === 29 ? "Communication for teams far from home" : `Topic ${index + 1}`, href: `#many-${index}`, current: index === 29 }));

const levels = [
  { value: "beginner", label: "Beginner", hint: "No experience needed." },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

const chapters = [
  {
    id: "1",
    title: "Getting started",
    lessons: [
      { id: "what", title: "What Git is", href: HERE, finished: true },
      { id: "commit", title: "Your first commit", href: HERE, current: true },
    ],
  },
  {
    id: "2",
    title: "Working with others",
    lessons: [
      { id: "branches", title: "Branches", href: HERE },
      { id: "long", title: LONG, href: HERE },
    ],
  },
];

/** Landmarks need their own name in each of the two previews. */
function useNamed() {
  const mode = useForcedMode();
  return (name: string) => (mode ? `${name}, ${mode} preview` : name);
}

function FrontTablePreview() {
  const named = useNamed();
  return (
    <FrontTable
      labels={{ newest: named("Newest course"), alsoNew: named("Also new") }}
      course={{
        id: 1,
        ...intro,
        level: "Beginner",
        chapters: [
          { id: 1, title: "Getting started", lessons: [{ id: 1, title: "What Git is", href: HERE }, { id: 2, title: "Your first commit", href: HERE }] },
          { id: 2, title: "Working with others", lessons: [{ id: 3, title: LONG, href: HERE }] },
        ],
      }}
      alsoNew={[{ id: 2, title: LONG, href: HERE, level: "Intermediate", author: { name: "Bayu", href: HERE }, lessonCount: 1, cover: "sky" }]}
    />
  );
}

const intro = {
  title: "Intro to Git",
  href: HERE,
  description: "Save your work, undo mistakes and work with other people on GitHub.",
  topic: "Backend",
  level: "Beginner" as const,
  author: { name: "Dimas Saputra" },
  lessonCount: 4,
};

const mentor = {
  name: "Rina Putri",
  href: HERE,
  headline: "Backends that stay simple, and the code review that keeps them so.",
  topics: ["Backend", "English for work"],
  open: true,
  courseCount: 4,
};

function ToastButtons() {
  const toast = useToast();
  return (
    <Row>
      <Button onClick={() => toast({ title: "Draft saved", description: "Only you can see it until you publish." })}>Saved</Button>
      <Button onClick={() => toast({ title: "Course unpublished", description: "It's hidden from the catalog.", action: { label: "Undo", onClick: () => toast({ title: "Course published again" }) } })}>With undo</Button>
      <Button onClick={() => toast({ title: "Couldn't publish", description: "Add at least one lesson first.", tone: "error" })}>Error</Button>
    </Row>
  );
}

/** A menu item asks for confirmation. The focus goes back to the menu button. */
function DeleteFromMenu() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Menu label="Lesson options" items={[{ label: "Delete", icon: "delete", tone: "danger", onSelect: () => setOpen(true) }]} />
      <ConfirmDialog open={open} onOpenChange={setOpen} title="Delete this lesson?" description="This can't be undone." confirmLabel="Delete" tone="danger" onConfirm={wait} />
    </>
  );
}

function Controlled() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Rename lesson</Button>
      <Dialog title="Rename lesson" open={open} onOpenChange={setOpen} keepOnOutsideClick>
        <Stack>
          <Field label="Lesson title">
            <Input defaultValue="Your first commit" />
          </Field>
          <Row justify="end">
            <Button variant="primary" onClick={() => setOpen(false)}>
              Save
            </Button>
          </Row>
        </Stack>
      </Dialog>
    </>
  );
}

function FrameACover() {
  const [placing, setPlacing] = useState<Placing>({ across: 50, down: 50, zoom: 1.4 });
  return <CoverFrame picture={{ src: PICTURE, width: 40, height: 40, ...placing }} onMove={setPlacing} onFile={() => {}} onRemove={() => {}} />;
}

function PickACover() {
  const [cover, setCover] = useState<CoverKind>("indigo");
  return <CoverPicker value={cover} onValueChange={setCover} />;
}

const sampleOutline: OutlineChapter[] = [
  {
    key: "1",
    title: "Getting started",
    lessons: [
      { key: "1", title: "What Git is", href: HERE },
      { key: "2", title: "Your first commit", href: HERE },
      { key: "3", title: LONG, note: "Empty, readers don't see it", empty: true, href: HERE },
    ],
  },
  { key: "2", title: "Working with others", lessons: [{ key: "4", title: "Branches", href: HERE }] },
  { key: "3", title: "Later", lessons: [] },
];

function EditOutline({ start, full }: { start: OutlineChapter[]; full?: boolean }) {
  const [list, setList] = useState(start);
  const next = useRef(0);
  const [half, setHalf] = useState(false);
  return (
    <Stack>
      <OutlineEditor chapters={list} onChange={setList} onHalfTyped={setHalf} maxTitle={120} maxChapters={full ? 1 : 30} maxLessons={full ? 1 : 100} newKey={() => `new-${++next.current}`} />
      {half && <Text size="sm" tone="muted">A title is typed but not added yet.</Text>}
    </Stack>
  );
}

/** Lists inside lists, more than anyone needs: the page must not get wider. */
const deepList = (levels: number): ReactNode => <BulletList numbered={levels % 2 > 0} items={[<Fragment key="level"><Text>A list with {levels - 1} inside</Text>{levels > 1 && deepList(levels - 1)}</Fragment>]} />;

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 1500));
const fail = async () => {
  await wait();
  throw new Error("preview");
};

/** The editor is heavy, so its code is only fetched when someone opens it here. */
const Editor = lazy(() => import("#parts/lesson-editor").then((part) => ({ default: part.LessonEditor })));

const written = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Saving a snapshot" }] },
    { type: "paragraph", content: [{ type: "text", text: "A commit saves a snapshot. Type / on an empty line for blocks." }] },
    { type: "callout", content: [{ type: "text", text: "Save often." }] },
    { type: "file", attrs: { id: "0123456789abcdef0123456789abcdef", name: "Git cheat sheet", kind: "pdf", bytes: 184_320 } },
    { type: "paragraph" },
  ],
};

function EditorPreview() {
  const named = useNamed();
  const [open, setOpen] = useState(false);
  if (!open) return <Button onClick={() => setOpen(true)}>Open the editor</Button>;
  return (
    <Suspense fallback={<Skeleton shape="block" />}>
      <Editor
        body={written}
        label={named("Lesson text")}
        onChange={() => {}}
        onUpload={async () => {
          await wait();
          return { problem: "This is only a preview, so nothing is uploaded." };
        }}
        imageSrc={() => PICTURE}
        onUploadFile={async (file, { signal, onProgress }) => {
          // A slow connection, so the progress and "Stop" can be seen.
          for (let sent = 0; sent < file.size && !signal.aborted; sent += file.size / 20) {
            onProgress(sent);
            await new Promise((resolve) => setTimeout(resolve, 150));
          }
          if (signal.aborted) return { problem: "Adding the file was stopped." };
          return /\.pdf$/i.test(file.name) ? { id: "0123456789abcdef0123456789abcdef", kind: "pdf" as const, bytes: file.size || 1 } : { problem: "This is only a preview: it takes a file whose name ends in .pdf, and uploads nothing." };
        }}
        fileTypes=".pdf,.docx,.txt,.md,.csv"
        maxFileName={120}
        maxFileBytes={20_000_000}
        safeLink={(address) => (/^(https?:\/\/|mailto:)\S+$/.test(address) ? address : undefined)}
        namesAnotherSite={(words, href) => words.includes("example.com") && !href.includes("example.com")}
        maxCaption={500}
        videoIdFrom={(address) => /^https:\/\/(?:youtu\.be\/|www\.youtube\.com\/watch\?v=)([\w-]{11})$/.exec(address)?.[1]}
      />
    </Suspense>
  );
}

/** Loads YouTube only when asked. */
function VideoPreview() {
  const mode = useForcedMode();
  const [open, setOpen] = useState(false);
  if (!open) return <Button onClick={() => setOpen(true)}>Show a video</Button>;
  return <Video videoId="aqz-KE-bpKQ" title={mode ? `Big Buck Bunny, ${mode} preview` : "Big Buck Bunny"} />;
}

const writingChapters = [
  { id: 1, title: "Getting started", lessons: [{ id: 1, title: "What Git is", href: HERE }, { id: 2, title: "Your first commit", href: HERE, current: true }] },
  { id: 2, title: "Branches", lessons: [{ id: 3, title: LONG, href: HERE, empty: true }] },
];

function TitlePreview() {
  const named = useNamed();
  const [title, setTitle] = useState("Your first commit");
  return <TitleInput label={named("Lesson title")} value={title} maxLength={120} under="Lesson 2 of 3" within="Getting started" error={title.trim() ? undefined : "Give the lesson a title. Readers find the lesson by it."} onValueChange={setTitle} />;
}

function Speaks() {
  const { say } = useAnswer();
  return <Button onClick={() => say({ text: "“Intro to Git” is off the catalog.", act: { label: "Allow again", run: () => {} } })}>Say what happened</Button>;
}

function MovingPreview() {
  const [swapped, setSwapped] = useState(false);
  return (
    <Stack align="start">
      <Button onClick={() => setSwapped(!swapped)}>Swap</Button>
      <Moving>
        <Text>{swapped ? "Second, then first." : "First, then second."}</Text>
      </Moving>
    </Stack>
  );
}

const previewRows = [
  { id: 1, title: "Intro to Git", href: HERE, author: "Rina", topic: "Backend", when: "published 3 days ago", cover: "sky" as const, actions: <Button size="sm">Take off</Button> },
  { id: 2, title: LONG, author: LONG, topic: LONG, when: "published 2 months ago", picture: { src: PICTURE, across: 50, down: 50, zoom: 1 }, actions: <Button size="sm">Take off</Button> },
];

export const previews: Record<string, ComponentType> = {
  "admin-desk": () => {
    const named = useNamed();
    const list = (id: string, title: string) => (
      <DeskSection id={named(id)} title={named(title)} count="1" note="What the list is about.">
        <Text>The list.</Text>
      </DeskSection>
    );
    return <AdminDesk title="Admin" jumpLabel={named("On this page")} jump={[{ href: HERE, label: named("Published"), count: 1 }]} first={list("published", "Published courses")} second={list("off", "Taken off by an admin")} third={list("topics", "Topics")} />;
  },

  "admin-find": () => {
    const named = useNamed();
    return <AdminFind action={HERE} label={named("Search the courses below")} placeholder="Search title or author" orderLabel={named("Order of the courses")} search="" order="newest" orders={[{ value: "newest", label: "Newest first" }, { value: "title", label: "Title, A to Z" }]} onAsk={() => {}} />;
  },

  "answer-line": () => (
    <Answers>
      <Stack align="start">
        <AnswerLine />
        <Speaks />
      </Stack>
    </Answers>
  ),

  "course-rows": () => {
    const named = useNamed();
    const buttons = (goOn: string) => <><Button size="sm" variant="primary">{goOn}</Button><Button size="sm">Remove</Button></>;
    return (
      <Stack>
        <CourseRows label={named("Published courses")} rows={previewRows} more={{ shown: "Showing 2 of 57", next: { href: HERE, label: named("Show 20 more") } }} />
        <CourseRows label={named("Saved courses")} wideActions rows={previewRows.map((row, at) => ({ ...row, when: `${at} of 5 finished`, actions: buttons(at ? "Go on with lesson 2" : "Start reading") }))} />
      </Stack>
    );
  },

  moving: () => <MovingPreview />,

  "note-rows": () => {
    const named = useNamed();
    const actions = <Button size="sm">Remove bookmark</Button>;
    return (
      <NoteRows
        label={named("Notes")}
        rows={[
          { id: 1, title: "Undo a mistake", href: HERE, course: "Intro to Git", when: "written 3 days ago", text: "git restore puts a file back.\n\n  git restore notes.txt", actions },
          { id: 2, title: LONG, href: HERE, course: LONG, when: "written just now", text: Array(8).fill(LONG).join("\n") },
          { id: 3, title: "الفروع", href: HERE, course: "Git", when: "bookmarked 2 hours ago", actions },
        ]}
        more={{ shown: "Showing 3 of 57", next: { href: HERE, label: named("Show 20 more notes") } }}
      />
    );
  },

  "topic-rows": () => {
    const named = useNamed();
    return <TopicRows label={named("Topics")} rows={[{ id: 1, name: "Frontend", hidden: false, meta: "3 published courses", actions: <Button size="sm">Hide</Button> }, { id: 2, name: LONG, hidden: true, meta: "0 published courses", actions: <Button size="sm">Show</Button> }]} />;
  },

  "title-input": () => <TitlePreview />,

  "typing-help": () => {
    const named = useNamed();
    return (
      <TypingHelp title={named("What you can type")} items={[{ keys: ["/"], does: "On an empty line: a block." }, { keys: ["Ctrl", "B"], does: "Bold." }]}>A picture can also be dropped on the text.</TypingHelp>
    );
  },

  "writing-outline": () => {
    const named = useNamed();
    return <WritingOutline label={named("Lessons of a course")} courseTitle="Intro to Git" courseHref={HERE} state={<Badge tone="muted">Draft</Badge>} chapters={writingChapters} onAddLesson={() => {}} />;
  },

  "writing-layout": () => {
    const named = useNamed();
    return (
      <WritingLayout
        embedded
        title="Your first commit"
        foldLabel={named("Lessons and what you can type")}
        outline={<WritingOutline label={named("Outline")} courseTitle="Intro to Git" courseHref={HERE} chapters={writingChapters} />}
        help={<TypingHelp title={named("What you can type here")} items={[{ keys: ["/"], does: "On an empty line: a block." }]} />}
        end={<SaveState state="saved">Saved</SaveState>}
      >
        <Text>The title and the text of the lesson.</Text>
      </WritingLayout>
    );
  },

  "lesson-editor": () => <EditorPreview />,

  "lesson-image": () => (
    <Stack>
      <LessonImage src={PICTURE} alt="The outline of a person" width={40} height={40} />
      <LessonImage src={PICTURE} alt="The outline of a person" caption="A caption is for every reader. A long one wraps, and is never wider than the text of the lesson around the picture." width={40} height={40} />
      <LessonImage src={PICTURE} alt="The outline of a person" caption="صورة لشخص، مع شرح تحتها." width={40} height={40} />
      <LessonImage src="data:image/png;base64,AAAA" alt="A diagram of two branches" />
    </Stack>
  ),

  "lesson-file": () => (
    <LessonBody>
      <LessonFile href={HERE} name="Git cheat sheet" kind="pdf" bytes={184_320} />
      <LessonFile href={HERE} name="Practice tasks for the whole course, to print and fill in by hand before the next meeting" kind="docx" bytes={3_200_000} />
      <LessonFile href={HERE} name="ملاحظات الدرس" kind="txt" bytes={420} />
      <LessonFile href={HERE} name="Notes" kind="md" bytes={12_300} />
      <LessonFile href={HERE} name="" kind="csv" bytes={19_999_999} />
    </LessonBody>
  ),

  video: () => <VideoPreview />,

  "cover-picker": () => <PickACover />,

  "filter-bar": () => {
    const named = useNamed();
    return (
      <Page embedded width="full">
        <FilterBar
          topics={<QuickFilter label={named("Topics above the list")} choices={topicChoices} />}
          picks={<PickMenu label={named("Level")} listLabel={named("Levels")} choices={levelChoices} />}
        />
      </Page>
    );
  },

  "pick-menu": () => {
    const named = useNamed();
    return (
      <Row>
        <PickMenu label={named("Level")} listLabel={named("Levels")} choices={levelChoices} />
        <Text size="sm" tone="muted">
          A list of links that looks like a select.
        </Text>
      </Row>
    );
  },

  "view-switch": () => (
    // The attribute keeps the choice to this box. On a page without it, the whole page follows.
    <div data-views="" className="flex flex-col gap-3">
      <ViewSwitch />
      <Text size="sm" tone="muted">
        Covers or rows for every card and shelf of the page, remembered in this browser. A phone always gets rows, and has no button.
      </Text>
      <CourseGrid>
        <CourseCard {...intro} />
      </CourseGrid>
    </div>
  ),

  results: () => (
    <Stack>
      <HiddenTitle title="Catalog" />
      <ResultsHeader title="2 courses for “git”" back={{ label: "Show all courses", href: HERE }} />
      <ResultsHeader title="Raden Mas Bagaskara Wicaksono Adiningrat" member={{ line: "3 courses in Frontend and Design" }} back={{ label: "Show all courses", href: HERE }} />
      <NothingFound message="No course or lesson matches “zzzz”." actions={<ButtonLink href={HERE}>Clear search</ButtonLink>} />
    </Stack>
  ),

  shelf: () => (
    <Shelves>
      <Shelf title="Frontend" count="6 courses" all={{ label: "All 6", href: HERE }} cards={2}>
        <CourseGrid>
          <CourseCard {...intro} topicSaid />
          <CourseCard title="Design tokens in practice" href={HERE} level="Advanced" cover="close" topicSaid />
        </CourseGrid>
      </Shelf>
      <Shelf title="Mobile" cards={1}>
        <Invite message="Nobody has written a Mobile course yet." action={{ label: "Write the first one", href: HERE }} />
      </Shelf>
    </Shelves>
  ),

  "front-table": FrontTablePreview,

  "last-read": () => (
    <Stack>
      <ReadButton course={1} href={HERE} />
      <ReadingBlock course={1} />
      <Text size="sm" tone="muted">
        “Start reading” until this browser remembers a lesson. The block stays away until it remembers one of another course.
      </Text>
    </Stack>
  ),

  form: () => (
    <Form onSubmit={() => undefined}>
      <Field label="Title of the course">
        <Input placeholder="Press Enter to send" />
      </Field>
      <Button type="submit" variant="primary">
        Create course
      </Button>
    </Form>
  ),

  hold: () => (
    <Stack>
      <Text size="sm" tone="muted">
        Waiting for an answer: the field can be read, not used.
      </Text>
      <Hold when>
        <Field label="Title of the course">
          <Input defaultValue="Intro to Git" />
        </Field>
      </Hold>
    </Stack>
  ),

  "form-bar": () => (
    <Stack>
      <Text size="sm" tone="muted">
        It stays at the bottom of the screen while what holds it is in view.
      </Text>
      <FormBar>
        <SaveState state="unsaved">Changes not saved</SaveState>
        <Button>Publish</Button>
        <Button variant="primary">Save changes</Button>
      </FormBar>
    </Stack>
  ),

  "application-rows": () => {
    const named = useNamed();
    const actions = <><Button size="sm">Approve</Button><Button size="sm">Decline</Button></>;
    return (
      <ApplicationRows
        label={named("Applications")}
        rows={[
          { id: 1, name: "Wulan", when: "Asked 3 days ago", headline: "Frontend developer, 4 years", bio: "I build web shops, and I explain CSS to my colleagues every week.", expertise: "CSS, HTML, accessible forms", link: { href: "https://example.org/wulan", label: "example.org/wulan" }, actions },
          { id: 2, name: LONG, when: "Asked just now", headline: LONG, bio: LONG, expertise: "Git", actions },
        ]}
      />
    );
  },

  "application-text": () => (
    <Stack gap="xl">
      <ApplicationText
        headline="Backend developer, 6 years with PostgreSQL"
        bio={"I look after the databases of a hospital in Malang.\n\nNew colleagues keep asking me the same things about slow queries, so I want to write the answers down once."}
        expertise="SQL, reading a query plan, Docker"
        link={{ href: "https://example.org/rina", label: "example.org/rina" }}
      />
      <ApplicationText headline={LONG} bio={LONG} expertise="Git" />
    </Stack>
  ),

  "my-course-rows": () => {
    const named = useNamed();
    return (
      <Stack gap="lg">
        <MyCourseRows
          label={named("Courses")}
          headingLevel={3}
          items={[
            { id: 1, title: "Intro to Git", href: HERE, state: "published", changed: "Changed 3 hours ago", see: <TextLink href={HERE}>See what readers see</TextLink> },
            { id: 2, title: "Reading a slow query", href: HERE, state: "draft", cover: "sky", changed: "Changed yesterday" },
            { id: 3, title: "A course with a picture", href: HERE, state: "unpublished", changed: "Changed 2 days ago", picture: { src: PICTURE, across: 50, down: 30, zoom: 1.5 } },
            { id: 4, title: LONG, href: HERE, state: "taken-off", cover: "soft", changed: "Changed last week" },
          ]}
        />
        <MyCourseRows
          label={named("Courses with buttons")}
          headingLevel={3}
          items={[
            { id: 1, title: "Intro to Git", href: HERE, state: "published", changed: "Changed 3 hours ago", actions: <><Button size="sm">Unpublish</Button><Button size="sm" variant="destructive">Delete</Button></> },
            { id: 2, title: LONG, state: "draft", cover: "sky", changed: "Changed yesterday", actions: <Button size="sm" variant="destructive">Delete</Button> },
          ]}
        />
      </Stack>
    );
  },

  "course-sketch": () => (
    <Row>
      <CourseSketch title="Your course" faint author="Rina Wulandari" />
      <CourseSketch title={LONG} description="What this course is about, in a sentence or two." author="Rina Wulandari" lessonCount={3} picture={{ src: PICTURE, across: 50, down: 50, zoom: 1 }} />
      <CourseSketchRow title={LONG} line="Beginner, 3 lessons, Rina Wulandari" />
    </Row>
  ),

  "course-state": () => (
    <Row>
      <CourseState state="draft" />
      <CourseState state="published" />
      <CourseState state="unpublished" />
      <CourseState state="taken-off" />
    </Row>
  ),

  "cover-frame": () => (
    <Stack gap="xl">
      <FrameACover />
      <CoverFrame cover="sky" onMove={() => {}} onFile={() => {}} onRemove={() => {}} limit="Up to 10 MB." />
    </Stack>
  ),

  "cover-mark": () => (
    <Row>
      {coverKinds.map((kind) => (
        <CoverMark key={kind} title="Intro to Git" cover={kind} />
      ))}
      <CoverMark title="Intro to Git" picture={{ src: PICTURE, across: 50, down: 50, zoom: 2 }} />
    </Row>
  ),

  desk: () => (
    <Desk
      outline={<Text>The work itself.</Text>}
      about={<Text>What is said about it.</Text>}
      bar={
        <FormBar beside>
          <SaveState state="saved">Saved</SaveState>
          <Button variant="primary">Publish</Button>
        </FormBar>
      }
      foot={<Button variant="destructive">Delete course</Button>}
    />
  ),

  "done-note": () => (
    <DoneNote text="Published. It is on the catalog now.">
      <TextLink href={HERE}>See what readers see</TextLink>
    </DoneNote>
  ),

  invitation: () => (
    <Invitation
      title="You have not written a course yet"
      description="A course starts with a title. You can publish it as soon as one lesson has text."
      action={<Button variant="primary">Write a course</Button>}
      aside={<CourseSketch title="Your first course" faint author="Rina Wulandari" />}
    />
  ),

  "moves-between-pages": () => (
    <MovesBetweenPages name={`kit-${useId().replace(/[^a-z0-9]/gi, "")}`}>
      <Text>It moves to its place on the next page.</Text>
    </MovesBetweenPages>
  ),

  "problem-list": () => (
    <ProblemList
      title="Before you can publish"
      items={[
        { text: "Choose a topic.", find: () => null },
        { text: "Write at least one lesson. Empty lessons are not shown to readers.", find: () => null },
      ]}
    />
  ),

  "outline-editor": () => (
    <Stack gap="xl">
      <EditOutline start={sampleOutline} />
      <EditOutline start={[]} />
      <EditOutline start={[{ key: "1", title: "At its limit", lessons: [{ key: "1", title: "The only lesson" }] }]} full />
    </Stack>
  ),

  "save-state": () => (
    <Stack gap="sm">
      <SaveState state="saved">Saved</SaveState>
      <SaveState state="saving">Saving…</SaveState>
      <SaveState state="unsaved">Changes not saved</SaveState>
      <SaveState state="problem" onRetry={() => {}}>
        Not saved. Try again.
      </SaveState>
    </Stack>
  ),

  answer: () => (
    <Stack>
      <Answer>
        Published. It is on the catalog now. <TextLink href={HERE}>See what readers see</TextLink>
      </Answer>
      <Answer bad>That did not go through. Check your connection and try again.</Answer>
    </Stack>
  ),

  "back-button": () => (
    <Row>
      <BackButton />
      <Text size="sm" tone="muted">
        Only shows when there is a page to go back to.
      </Text>
    </Row>
  ),

  alert: () => (
    <Stack>
      <Alert title="This course is a draft">Only you can see it until you publish.</Alert>
      <Alert tone="danger" title="The YouTube link didn't work">
        Check that the video is public, then paste it again.
      </Alert>
      <Alert title="A title on its own" />
    </Stack>
  ),

  avatar: () => (
    <Row>
      <Avatar name="Dimas Saputra" size="lg" />
      <Avatar name="Rani Ayu" />
      <Avatar name="Sekar Kinasih" />
      <Avatar name="Bayu" size="sm" />
      <Avatar name="Nadia Putri" src={PICTURE} />
    </Row>
  ),

  badge: () => (
    <Row>
      <Badge tone="primary">Frontend</Badge>
      <Badge>Backend</Badge>
      <Badge tone="outline">Beginner</Badge>
      <Badge tone="muted" dot>
        Draft
      </Badge>
      <Badge tone="primary" dot>
        Published
      </Badge>
      <Badge tone="danger">Unpublished</Badge>
    </Row>
  ),

  breadcrumb: () => {
    const named = useNamed();
    return <Breadcrumb label={named("Breadcrumb")} items={[{ label: "Catalog", href: HERE }, { label: "Backend", href: HERE }, { label: LONG }]} />;
  },

  button: () => (
    <Stack>
      <Row>
        <Button variant="primary">Start course</Button>
        <Button variant="secondary">Save draft</Button>
        <Button>Preview</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="link">View all</Button>
        <Button variant="destructive">Delete course</Button>
        <Button variant="destructive" filled>
          In the dialog that asks
        </Button>
      </Row>
      <Row>
        <Button variant="primary" size="sm">
          Small
        </Button>
        <Button variant="primary">Default</Button>
        <Button variant="primary" size="lg">
          Large
        </Button>
        <Button variant="primary" disabled>
          Disabled
        </Button>
        <Button variant="primary" loading busyLabel="Publishing">
          Publish
        </Button>
        <Button loading busyLabel="Saving">
          Save changes
        </Button>
      </Row>
      <Row>
        <Button icon="plus">Add lesson</Button>
        <ButtonLink href={HERE} iconEnd="arrow-right">
          Next lesson
        </ButtonLink>
        <IconButton label="Add" icon="plus" variant="outline" size="sm" />
        <IconButton label="Course settings" icon="settings" variant="outline" />
        <IconButton label="Share" icon="share" variant="outline" size="lg" />
        <IconButton label="Delete" icon="delete" disabled />
        <IconButton label="Edit" icon="edit" href={HERE} />
      </Row>
      <Button block>A button as wide as its box, with a label long enough to take two lines on a phone</Button>
    </Stack>
  ),

  callout: () => (
    <Callout>
      <Text>
        Run <InlineCode>git status</InlineCode> first to see what will be saved.
      </Text>
      <Text>
        Stuck? Read <TextLink href={HERE}>what a commit is</TextLink> again.
      </Text>
    </Callout>
  ),

  card: () => (
    <Stack>
      <Card
        title="Publish Intro to Git"
        description="It goes on the catalog straight away."
        actions={
          <>
            <Button>Not yet</Button>
            <Button variant="secondary">Preview</Button>
          </>
        }
      >
        <Text size="sm">4 lessons, about 40 minutes.</Text>
      </Card>
      <Card>
        <Text>A card with no title.</Text>
      </Card>
    </Stack>
  ),

  "check-group": () => {
    const [picked, setPicked] = useState(["1", "3"]);
    return (
      <Field label="Topics" help="At most 3. With 3 picked, the others wait.">
        <CheckGroup
          options={["Frontend", "Backend", "UI/UX", "Mobile", LONG, "قواعد البيانات"].map((label, at) => ({ value: String(at), label }))}
          value={picked}
          onValueChange={setPicked}
          most={3}
        />
      </Field>
    );
  },

  "code-block": () => {
    const named = useNamed();
    return (
      <Stack>
        <CodeBlock label={named("Terminal commands")} code={'git add .\ngit commit -m "first commit"'} />
        <CodeBlock label={named("A long line")} code={'git log --graph --oneline --decorate --all --since="two weeks ago" --author="Dimas Saputra"'} />
        <Text>
          Type <InlineCode>git init</InlineCode> in your project folder.
        </Text>
      </Stack>
    );
  },

  "confirm-dialog": () => (
    <Row>
      <ConfirmDialog trigger={{ label: "Unpublish" }} title="Unpublish this course?" description="It disappears from the catalog. You can publish it again any time." confirmLabel="Unpublish" onConfirm={wait} />
      <ConfirmDialog trigger={{ label: "Delete course", variant: "destructive" }} title="Delete this course?" description="All its lessons are deleted too. This can't be undone." confirmLabel="Delete" busyLabel="Deleting" tone="danger" onConfirm={wait} />
      <ConfirmDialog trigger={{ label: "One that fails" }} title="Publish Intro to Git?" description="Confirm to see the error message." confirmLabel="Publish" onConfirm={fail} />
      <DeleteFromMenu />
    </Row>
  ),

  "course-card": () => (
    <Stack>
      <CourseCard {...intro} headingLevel={3} />
      <CourseCard title={LONG} href={HERE} description="A long title and a long description still keep the card tidy. The description stops after three lines, however much the author writes about branches, pull requests, reviews and merging." topic="Communication for teams far from home" level="Intermediate" status="Draft" author={{ name: "Raden Mas Bagaskara Wicaksono Adiningrat" }} lessonCount={1} cover="soft" headingLevel={3} />
      <CourseCard title="Figma for developers" href={HERE} status="Unpublished" cover="sky" headingLevel={3} />
      <CourseCard {...intro} author={{ name: "Dimas Saputra", href: HERE }} seed={1} match={{ number: 2, title: "Your first commit", href: HERE, words: ["commit"] }} />
      <CourseCard title="A course with a picture of its own" href={HERE} level="Beginner" lessonCount={3} picture={{ src: PICTURE, across: 50, down: 30, zoom: 1.4 }} />
    </Stack>
  ),

  "mentor-card": () => (
    <Stack>
      <MentorCard {...mentor} headingLevel={3} />
      <MentorCard name="Bayu" href={HERE} open={false} headingLevel={3} />
      <MentorCard name={LONG} href={HERE} headline={LONG} topics={[LONG, "Communication for teams far from home", "UI/UX"]} open={false} courseCount={1} headingLevel={3} />
      <MentorCard name="محمد الأمين" href={HERE} headline="أكتب واجهات خلفية منذ عشر سنوات، وأحب Git." topics={["Backend", "قواعد البيانات"]} open courseCount={12} headingLevel={3} />
    </Stack>
  ),

  "mentor-grid": () => (
    <MentorGrid>
      <MentorCard {...mentor} headingLevel={3} />
      <MentorCard name="Bayu" href={HERE} open={false} headingLevel={3} />
      <MentorCard name="Dimas Saputra" href={HERE} headline="Mobile apps that still work without a signal." topics={["Mobile"]} open courseCount={2} headingLevel={3} />
    </MentorGrid>
  ),

  "mentor-header": () => (
    <Stack gap="xl">
      <MentorHeader
        name={mentor.name}
        headline={mentor.headline}
        about={"I have written backends for ten years, first for a bank and now for a hospital.\n\nBring the code you are stuck on. We read it together."}
        topics={[{ name: "Backend", href: HERE }, { name: "English for work", href: HERE }]}
        languages={["Indonesian", "English"]}
        timeZone="Jakarta (UTC+7)"
        open
        action={<Button variant="primary" size="lg">Book a session</Button>}
      />
      <MentorHeader name="Bayu" open={false} />
      <MentorHeader name={LONG} headline={LONG} about={LONG} topics={[{ name: LONG, href: HERE }, { name: "UI/UX" }]} languages={[LONG]} timeZone="Port-aux-Français (UTC+5)" open={false} />
      <MentorHeader name="محمد الأمين" headline="أكتب واجهات خلفية منذ عشر سنوات، وأحب Git." about="أحضر الكود الذي توقفت عنده." topics={[{ name: "قواعد البيانات", href: HERE }, { name: "Backend" }]} languages={["العربية", "English"]} timeZone="Cairo (UTC+2)" open />
    </Stack>
  ),

  "mentor-state": () => (
    <Row>
      <MentorState open />
      <MentorState open={false} />
    </Row>
  ),

  "session-state": () => (
    <Row>
      <SessionState state="pending" />
      <SessionState state="confirmed" />
      <SessionState state="declined" />
      <SessionState state="cancelled" />
      <SessionState state="completed" />
      <SessionState state="not-answered" />
    </Row>
  ),

  "course-cover": () => (
    <Stack gap="sm">
      {coverKinds.map((kind) => (
        <Stack key={kind} gap="xs">
          <CourseCover kind={kind} />
          <Text size="sm" tone="muted">
            {kind}
          </Text>
        </Stack>
      ))}
    </Stack>
  ),

  "course-grid": () => (
    <CourseGrid>
      <CourseCard {...intro} headingLevel={3} />
      <CourseCard title="Design tokens in practice" href={HERE} topic="UI/UX" lessonCount={4} cover="close" headingLevel={3} />
      <Skeleton shape="course-card" />
    </CourseGrid>
  ),

  "course-header": () => (
    <Stack>
      <CourseHeader
        {...{ title: intro.title, description: intro.description, lessonCount: intro.lessonCount }}
        topic={{ name: intro.topic, href: HERE }}
        level={{ name: intro.level, href: HERE }}
        author={{ name: intro.author.name, href: HERE }}
        chapterCount={2}
        action={<Button variant="primary" size="lg" iconEnd="arrow-right">Start reading</Button>}
      />
      <CourseHeader title={LONG} description={LONG} topic={{ name: LONG }} level={{ name: "Advanced" }} author={{ name: "Raden Mas Bagaskara Wicaksono Adiningrat" }} lessonCount={1} cover="soft" />
      <CourseHeader title="مقدمة إلى Git" description="احفظ عملك، وتراجع عن الأخطاء، واعمل مع الآخرين على GitHub دون أن تمحو عملهم." topic={{ name: "Backend" }} author={{ name: "محمد" }} lessonCount={1} cover="sky" />
      <CourseHeader title="はじめてのGit：変更を保存して、間違いを元に戻し、ほかの人と一緒に作業する" description="مقدمة إلى Git: احفظ عملك وتراجع عن الأخطاء." lessonCount={0} cover="close" />
    </Stack>
  ),

  "start-reading": () => <StartReading course={0} lessons={[{ id: 1, title: "What Git is", href: HERE }]} />,

  "course-layout": () => (
    <CourseLayout header={<CourseHeader title={intro.title} description={intro.description} lessonCount={intro.lessonCount} />}>
      <Text>The lessons stand here.</Text>
    </CourseLayout>
  ),

  "course-outline": () => {
    const named = useNamed();
    return (
      <Stack>
        <CourseOutline
          label={named("Lessons on a course page")}
          course={0}
          chapters={[
            { id: "1", title: "Getting started", lessons: [{ id: 1, title: "What Git is", href: HERE, finished: true }, { id: 2, title: LONG, href: HERE, finished: true }] },
            { id: "2", title: "صباح الخير", lessons: [{ id: 3, title: "الفروع", href: HERE, finished: true }, { id: 4, title: "Git", href: HERE }] },
          ]}
        />
        <CourseOutline course={0} chapters={[]} none={<Button variant="primary">Browse the catalog</Button>} />
      </Stack>
    );
  },

  "more-courses": () => {
    const named = useNamed();
    return (
      <MoreCourses title={named("More Backend courses")} all={{ label: "All 13 in Backend", href: HERE }}>
        {["REST APIs with Express", "SQL: asking a database", "Docker for a small site", LONG].map((title) => (
          <CourseCard key={title} title={title} href={HERE} level="Beginner" author={{ name: "Bayu" }} lessonCount={3} headingLevel={3} />
        ))}
      </MoreCourses>
    );
  },

  "lesson-search": () => (
    <Stack>
      <LessonSearch value="" onChange={() => {}} />
      <NoLessonFound words={LONG} onShowAll={() => {}} />
    </Stack>
  ),

  "lesson-header": () => {
    const named = useNamed();
    return (
      <Stack gap="lg">
        <LessonHeader above={<Breadcrumb parents oneLine label={named("Lesson breadcrumb")} items={[{ label: "Catalog", href: HERE }, { label: LONG, href: HERE }]} />} title="Your first commit" number={2} of={5} chapter="Getting started" />
        <LessonHeader title={LONG} number={50} of={100} chapter={LONG} />
      </Stack>
    );
  },

  "lesson-aside": () => {
    const named = useNamed();
    return <LessonAside label={named("On this page, and the next lesson")} parts={[{ id: "button", title: "Put your project on GitHub" }, { id: "callout", title: LONG }]} next={{ title: "Undo a mistake", href: HERE }} />;
  },

  dialog: () => (
    <Row>
      <Dialog trigger={{ label: "Share course", icon: "share" }} title="Share Intro to Git" description="Anyone with the link can read it. No account needed.">
        <Field label="Course link">
          <Input readOnly defaultValue="https://learn.patria.dev/intro-to-git" />
        </Field>
      </Dialog>
      <Controlled />
    </Row>
  ),

  field: () => (
    <Stack>
      <Field label="Course title" help="Up to 60 characters.">
        <Input placeholder="e.g. Intro to Git" />
      </Field>
      <Field label="Course title" help="Up to 60 characters." error="Give the course a title.">
        <Input />
      </Field>
      <Field label="Short description" error="Keep it under 160 characters.">
        <Textarea defaultValue={LONG} />
      </Field>
      <Field label="Topic" error="Choose a topic.">
        <Select options={topicOptions} placeholder="Choose a topic" />
      </Field>
    </Stack>
  ),

  heading: () => (
    <Stack gap="sm">
      <Heading level={1}>Your first commit</Heading>
      <Heading level={2}>Working with others</Heading>
      <Heading level={3}>Chapter 2, lesson 1</Heading>
      <Heading level={4}>Branches</Heading>
    </Stack>
  ),

  "inline-text": () => (
    <Text>
      <Strong>Save often.</Strong> A commit is <Emphasis>not</Emphasis> a backup.
      <LineBreak />
      Push it too.
    </Text>
  ),

  input: () => (
    <Stack gap="sm">
      <Input label="Course title" placeholder="e.g. Intro to Git" />
      <Input label="Filled in" defaultValue={LONG} />
      <Input label="Turned off" defaultValue="You can't change this" disabled />
      <Input label="Read only" defaultValue="https://learn.patria.dev/intro-to-git" readOnly />
    </Stack>
  ),

  "lesson-body": () => {
    const named = useNamed();
    return (
      <LessonBody>
        <Heading level={3}>Saving a snapshot</Heading>
        <Text>A commit saves a snapshot of your project. Add the files you changed, then save them with a short message.</Text>
        <BulletList items={["every line you changed", "a place for comments", <TextLink key="link" href={HERE}>a button to merge</TextLink>]} />
        <BulletList numbered items={["Add the files.", "Write a message."]} />
        <BulletList
          numbered
          start={9}
          items={[
            <>
              <Text>Stage your changes.</Text>
              <CodeBlock label={named("Commands in a list")} code="git add ." />
            </>,
            <>
              <Text>Commit them. The message says:</Text>
              <BulletList items={["what changed", "why it changed"]} />
            </>,
          ]}
        />
        {deepList(12)}
        <Text>الإيداع يحفظ لقطة من مشروعك. يمكنك دائمًا الرجوع إليها لاحقًا.</Text>
        <BulletList items={["أضف الملفات.", "اكتب رسالة."]} />
      </LessonBody>
    );
  },

  "lesson-list": () => {
    const named = useNamed();
    return (
      <Stack>
        <LessonList label={named("Lessons")} courseTitle="Intro to Git" courseHref={HERE} chapters={chapters} />
        <LessonList label={named("Lessons of a new course")} courseTitle="A course with no lessons" chapters={[]} />
      </Stack>
    );
  },

  "lesson-tools": () => (
    <LessonTools>
      <Row>
        <Button>Write a note</Button>
        <Button icon="check">Mark as finished</Button>
      </Row>
    </LessonTools>
  ),

  "lesson-nav": () => {
    const named = useNamed();
    return (
      <Stack gap="lg">
        <LessonNav label={named("Middle lesson")} previous={{ title: "What Git is", href: HERE }} next={{ title: "Branches", href: HERE }} />
        <LessonNav label={named("First lesson")} next={{ title: LONG, href: HERE }} />
        <CourseEnd label={named("Last lesson")} courseTitle={LONG} courseHref={HERE} catalogHref={HERE} previous={{ title: LONG, href: HERE }} />
      </Stack>
    );
  },

  logo: () => (
    <Stack align="start">
      <Logo name={SITE} size="sm" />
      <Logo name={SITE} size="md" href={HERE} />
      <Logo name={SITE} size="lg" />
      <Logo name={SITE} markOnly />
    </Stack>
  ),

  menu: () => (
    <Row>
      <Menu
        label="Account menu"
        trigger="avatar"
        avatar={{ name: "Dimas Saputra" }}
        heading="Dimas Saputra"
        items={[
          { label: "My courses", href: HERE },
          { label: "Write a course", href: HERE, icon: "plus" },
          { label: "Only on a phone", href: HERE, phoneOnly: true },
          { label: "Sign out", tone: "danger", separated: true },
        ]}
      />
      <Menu
        label="Topics"
        items={[
          { label: "Frontend", hint: "3", href: HERE },
          { label: "Backend", hint: "2", href: HERE },
          { label: "Not open yet", disabled: true },
        ]}
      />
      <Menu label={LONG} items={[{ label: "Edit" }]} />
      <Menu
        label="Course actions"
        trigger="icon"
        items={[
          { label: "Edit", icon: "edit" },
          { label: LONG, icon: "share" },
          { label: "Delete", icon: "delete", tone: "danger", separated: true },
        ]}
      />
    </Row>
  ),

  "google-button": () => (
    <Row>
      <GoogleButton action={() => {}} />
      <GoogleButton action={() => {}} loading />
    </Row>
  ),

  "mode-scope": () => (
    <Stack gap="sm">
      {(["light", "dark"] as const).map((mode) => (
        <ModeScope key={mode} mode={mode}>
          <Page embedded gap="sm">
            <Heading level={3} size="sm">{`Always ${mode}`}</Heading>
            <Select label={`Topic in the ${mode} box`} options={topicOptions} />
          </Page>
        </ModeScope>
      ))}
    </Stack>
  ),

  "mode-switch": () => <ModeSwitch />,

  page: () => (
    <Page embedded width="narrow" gap="md">
      <Heading level={3}>A page holds its parts in a centred column</Heading>
      <Text tone="muted">It gives the space around the edges and between the parts.</Text>
    </Page>
  ),

  "page-header": () => {
    const named = useNamed();
    return (
      <Stack gap="xl">
        <PageHeader eyebrow="Lesson 2 of 4" within="Getting started" title="Your first commit" />
        <PageHeader title="Catalog" description="Courses written by members of Patria Developer." action={<Button variant="primary" icon="plus">Write a course</Button>} />
        <PageHeader
          above={<Breadcrumb label={named("Course breadcrumb")} items={[{ label: "Catalog", href: HERE }, { label: "Intro to Git" }]} />}
          title={LONG}
          meta={
            <>
              <Badge tone="primary">Backend</Badge>
              <Badge tone="outline">Beginner</Badge>
              <Text size="sm" as="span">
                4 lessons
              </Text>
            </>
          }
        />
      </Stack>
    );
  },

  pagination: () => {
    const named = useNamed();
    return (
      <Stack>
        <Pagination label={named("Pages, first")} page={1} pageCount={3} hrefFor={(page) => `#page-${page}`} />
        <Pagination label={named("Pages, middle")} page={6} pageCount={12} hrefFor={(page) => `#page-${page}`} />
        <Text size="sm" tone="muted">
          With one page there is nothing to show.
        </Text>
      </Stack>
    );
  },

  "quick-filter": () => {
    const named = useNamed();
    return (
      <Stack>
        <QuickFilter label={named("Topics")} choices={topicChoices.map(({ count, ...choice }) => choice)} />
        <QuickFilter label={named("State")} choices={topicChoices.slice(0, 3)} />
        <QuickFilter label={named("Many topics")} choices={manyChoices} />
      </Stack>
    );
  },

  "radio-group": () => {
    const id = useId();
    return (
      <Stack>
        <Field label="Level">
          <RadioGroup name={`${id}-level`} options={levels} defaultValue="beginner" />
        </Field>
        <RadioGroup label="Level, turned off" name={`${id}-off`} options={levels.slice(1)} defaultValue="intermediate" disabled />
      </Stack>
    );
  },

  row: () => (
    <Stack>
      <Row justify="between">
        <Text weight="bold">On the left</Text>
        <Button size="sm">On the right</Button>
      </Row>
      <Row gap="sm">
        {["Frontend", "Backend", "Mobile", "UI/UX", "English", "Design", "Data"].map((topic) => (
          <Badge key={topic}>{topic}</Badge>
        ))}
      </Row>
    </Stack>
  ),

  "search-box": () => {
    const named = useNamed();
    return (
      <Stack>
        <SearchBox label={named("Search courses")} placeholder="Search courses" />
        <SearchBox label={named("Search with a query")} defaultValue="git" keep={{ topic: "backend" }} />
      </Stack>
    );
  },

  section: () => (
    <Stack gap="xl">
      <Section title="Your courses" description="Drafts and published courses." action={<Button size="sm">New course</Button>}>
        <Text>Whatever the section holds goes here.</Text>
      </Section>
      <Section>
        <Text tone="muted">A section with no title.</Text>
      </Section>
    </Stack>
  ),

  select: () => (
    <Stack gap="sm">
      <Select label="Topic" options={topicOptions} placeholder="Choose a topic" />
      <Select label="Topic, picked" options={topicOptions} defaultValue="backend" />
      <Select label="Topic, a long one" options={[{ value: "long", label: LONG }]} defaultValue="long" />
      <Select label="Topic, turned off" options={topicOptions} defaultValue="mobile" disabled />
    </Stack>
  ),

  "sidebar-layout": () => {
    const named = useNamed();
    const sheet = useId();
    return (
      <SidebarLayout sheetId={sheet} sidebarLabel={named("All lessons")} sidebar={<LessonList label={named("Lessons in the sidebar")} courseTitle="Intro to Git" chapters={chapters.slice(0, 1)} />}>
        <Page embedded width="column">
          <LessonHeader title="Your first commit" number={2} of={4} chapter="Getting started" outlineId={sheet} />
          <Text>The lesson stands here. On a phone the list of lessons is in a sheet, which the button under the title opens.</Text>
        </Page>
      </SidebarLayout>
    );
  },

  "share-picture": () => (
    <div className="flex flex-wrap gap-3">
      {coverKinds.map((kind) => (
        <div key={kind} className="overflow-hidden rounded-md border [zoom:0.22]">
          <SharePicture cover={kind} siteName={SITE} line="Courses by members of Patria Developer." />
        </div>
      ))}
    </div>
  ),

  "site-footer": () => {
    const named = useNamed();
    return <SiteFooter siteName={SITE} navLabel={named("Footer")} links={[{ label: "Write a course", href: "#write" }, { label: "Privacy", href: "#privacy" }]} />;
  },

  "google-keeps": () => <GoogleKeeps />,

  "header-search": () => {
    const named = useNamed();
    return <HeaderSearch slashKey={false} label={named("Search in the header")} placeholder="Search courses and lessons" />;
  },

  "sign-in-panel": () => (
    // Room for the panel, which opens to the left of its word and below it.
    <div className="flex min-h-64 items-start justify-end">
      <SignInPanel>
        <GoogleButton action={() => {}} block />
      </SignInPanel>
    </div>
  ),

  "sign-in-door": () => (
    <SignInDoor title="Sign in" lead="Then you can start your course." said="You cancelled, so nothing happened." back={{ label: "Back to the catalog", href: HERE }}>
      <GoogleButton action={() => {}} />
    </SignInDoor>
  ),

  "site-header": () => {
    const named = useNamed();
    return (
      <SiteHeader
        siteName={SITE}
        homeHref={HERE}
        navLabel={named("Site")}
        links={[
          { label: "Catalog", href: "#catalog", current: true },
          { label: "My learning", href: "#learning" },
          { label: "My courses", href: "#courses" },
        ]}
        search={<HeaderSearch slashKey={false} label={named("Search")} placeholder="Search courses and lessons" />}
        mode={<ModeSwitch />}
        write={{ label: "Write a course", href: "#write" }}
        actions={<Menu label="Account menu" trigger="avatar" avatar={{ name: "Dimas Saputra" }} heading="Dimas Saputra" items={[{ label: "My courses", href: HERE }]} />}
      />
    );
  },

  skeleton: () => (
    <Stack>
      <Skeleton shape="title" />
      <Skeleton count={3} />
      <Row>
        <Skeleton shape="circle" />
      </Row>
      <Skeleton shape="block" />
      <Skeleton shape="course-card" />
    </Stack>
  ),

  "skip-link": () => (
    <Stack gap="sm">
      <Text size="sm" tone="muted">
        Hidden until Tab reaches it. It shows in the top left corner.
      </Text>
      <SkipLink />
    </Stack>
  ),

  split: () => (
    <Stack gap="xl">
      <Split side={<Card title="The smaller column">On a phone this comes last.</Card>}>
        <Text>The main column.</Text>
      </Split>
      <Split sideAt="start" side={<Card title="The smaller column">This one comes first, and stays in view.</Card>}>
        <Text>The main column.</Text>
      </Split>
    </Stack>
  ),

  stack: () => (
    <Stack gap="sm">
      <Badge>First</Badge>
      <Badge>Second</Badge>
      <Badge>Third</Badge>
    </Stack>
  ),

  "state-message": () => (
    <Stack>
      <StateMessage kind="empty" headingLevel={3} title="No Mobile courses yet" description="Know Flutter or Kotlin? Be the first to write one." action={<Button variant="primary">Write a course</Button>} />
      <StateMessage kind="error" headingLevel={3} title="The courses didn't load" description="Check your connection, then try again." action={<Button>Try again</Button>} />
      <StateMessage kind="refused" headingLevel={3} title="You can't open this draft" description="Only its author can see it." />
      <StateMessage kind="empty" headingLevel={3} title={LONG} description={LONG} />
      <StateMessage kind="not-found" headingLevel={3} title="This course isn't here" description="The link may be old, or the course was unpublished." action={<ButtonLink href={HERE}>Go to the catalog</ButtonLink>} />
      {(["not-found", "error", "refused"] as const).map((kind) => (
        <StateMessage key={kind} whole kind={kind} headingLevel={3} title="Instead of a whole page" description="The words at the left, the logo's shapes at the right." action={<ButtonLink href={HERE} variant="primary">Go to the catalog</ButtonLink>} />
      ))}
    </Stack>
  ),

  table: () => {
    const named = useNamed();
    const columns = [
      { key: "title", label: "Course" },
      { key: "status", label: "Status" },
      { key: "lessons", label: "Lessons", align: "end" as const },
      { key: "actions", label: "Actions", hideLabel: true, align: "end" as const },
    ];
    const actions = (title: string) => <Menu label={`Actions for ${title}`} trigger="icon" size="sm" items={[{ label: "Edit" }, { label: "Delete", tone: "danger" }]} />;
    return (
      <Stack>
        <Table
          caption={named("Your courses")}
          columns={columns}
          rows={[
            { id: "git", cells: { title: <TextLink href={HERE}>Intro to Git</TextLink>, status: <Badge tone="primary">Published</Badge>, lessons: 4, actions: actions("Intro to Git") } },
            { id: "long", cells: { title: LONG, status: <Badge tone="muted">Draft</Badge>, lessons: 12, actions: actions("the long course") } },
          ]}
        />
        <Table caption={named("No courses")} columns={columns} rows={[]} empty="You haven't written a course yet." />
      </Stack>
    );
  },

  text: () => (
    <Stack gap="sm">
      <Text size="lg">Large text for an opening line.</Text>
      <Text>A commit saves a snapshot of your project. You can always go back to it later.</Text>
      <Text size="sm" tone="muted">
        Small text for hints, meta and captions.
      </Text>
      <Text tone="danger" weight="bold">
        Something needs your attention.
      </Text>
    </Stack>
  ),

  "text-link": () => (
    <Text>
      Read <TextLink href={HERE}>how publishing works</TextLink> before you start. Then see{" "}
      <TextLink href="https://git-scm.com/doc" rel="noreferrer">
        the Git documentation
      </TextLink>
      .
    </Text>
  ),

  "item-list": () => {
    const named = useNamed();
    return (
      <ItemList
        label={named("Courses")}
        items={[
          { id: 1, title: "Intro to Git", href: HERE, badges: <Badge tone="primary">Published</Badge>, meta: "Changed 3 hours ago", actions: <TextLink href={HERE}>See what readers see</TextLink> },
          { id: 2, title: LONG, badges: <Badge tone="danger">Taken off by an admin</Badge>, meta: LONG, actions: <Button size="sm">Put back</Button> },
        ]}
      />
    );
  },

  "name-form": () => (
    <Stack>
      <NameForm label="New topic" submitLabel="Add topic" onSubmit={async () => true} />
      <NameForm label="New name" submitLabel="Rename" defaultValue="Backend" error="There is a topic with that name already." onSubmit={async () => false} />
    </Stack>
  ),

  textarea: () => (
    <Stack gap="sm">
      <Textarea label="Short description" placeholder="What will people be able to do after this course?" oneLine />
      <Textarea label="Turned off" defaultValue={LONG} disabled />
    </Stack>
  ),

  toast: () => {
    const named = useNamed();
    return (
      <Toaster label={named("Notifications")}>
        <ToastButtons />
      </Toaster>
    );
  },
};
