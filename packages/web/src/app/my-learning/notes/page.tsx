import { AnswerLine, Answers } from "@patria/platform-kit/parts/answer-line";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Invitation } from "@patria/platform-kit/parts/invitation";
import { NoteRows } from "@patria/platform-kit/parts/note-rows";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { PickMenu } from "@patria/platform-kit/parts/pick-menu";
import { QuickFilter } from "@patria/platform-kit/parts/quick-filter";
import { Row } from "@patria/platform-kit/parts/row";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import type { Metadata } from "next";
import { catalogPath, idFrom, lessonPath } from "@/address";
import { ago } from "@/ago";
import { cleanSearch, notesOf, notesPerStep } from "@/server/courses";
import { memberOrSignIn } from "@/server/member";
import { kept, learningPages, notesPath } from "../address";
import { RemoveBookmark } from "../remove-bookmark";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My notes" };

type Asked = string | string[] | undefined;
const first = (value: Asked) => [value].flat()[0];

export default async function MyNotesPage({ searchParams }: { searchParams: Promise<{ q?: Asked; course?: Asked; only?: Asked; more?: Asked }> }) {
  const member = await memberOrSignIn("/my-learning/notes");
  const asked = await searchParams;
  const [q, bookmarks] = [cleanSearch(first(asked.q) ?? ""), first(asked.only) === "bookmarks"];
  const { notes, found, total, among, course, steps } = await notesOf(member.id, { search: q, course: idFrom(first(asked.course)), bookmarks, steps: Number(first(asked.more)) });
  const now = { q, course, bookmarks };
  const time = new Date();
  const left = found - notes.length;
  return (
    <Page name="my-notes">
      <QuickFilter label="My learning pages" choices={learningPages("notes")} />
      <Answers>
        <PageHeader title="My notes" description="What you wrote under lessons, and the lessons you bookmarked. Only you see this." />
        <AnswerLine />
        {total > 0 && (
          <Row gap="md">
            <SearchBox action="/my-learning/notes" label="Search my notes" defaultValue={now.q} keep={kept({ ...now, q: "" })} />
            <PickMenu
              label="Course"
              listLabel="Courses"
              choices={[
                { label: "All courses", href: notesPath({ ...now, course: undefined }), current: now.course === undefined },
                ...among.map(({ id, title, count }) => ({ label: title, count, href: notesPath({ ...now, course: id }), current: now.course === id })),
              ]}
            />
            <PickMenu
              label="Show"
              listLabel="What to show"
              choices={[
                { label: "Notes and bookmarks", href: notesPath({ ...now, bookmarks: false }), current: !now.bookmarks },
                { label: "Only bookmarks", href: notesPath({ ...now, bookmarks: true }), current: now.bookmarks },
              ]}
            />
          </Row>
        )}
        {notes.length > 0 ? (
          <NoteRows
            label="My notes"
            rows={notes.map(({ lesson, course, text, writtenAt, bookmarkedAt }) => ({
              id: lesson.id,
              title: lesson.title,
              href: lessonPath(course, lesson),
              course: course.title,
              when: text ? `written ${ago(writtenAt, time)}` : `bookmarked ${ago(bookmarkedAt!, time)}`,
              text,
              actions: bookmarkedAt && <RemoveBookmark id={lesson.id} title={lesson.title} />,
            }))}
            more={found > notesPerStep ? { shown: `Showing ${notes.length} of ${found}`, next: left > 0 ? { href: notesPath({ ...now, more: steps + 1 }), label: `Show ${Math.min(notesPerStep, left)} more` } : undefined } : undefined}
          />
        ) : total > 0 ? (
          <StateMessage
            kind="empty"
            title={now.q ? `Nothing here matches “${now.q}”` : "Nothing here yet"}
            description={now.q ? "Try a shorter or a different word." : "Pick another course, or show notes too."}
            action={<ButtonLink href={notesPath()}>Show all my notes</ButtonLink>}
          />
        ) : (
          <Invitation
            title="You have no notes yet"
            description="At the end of a lesson, press “Write a note” or “Bookmark”. Then you find it here, also on your other devices."
            action={
              <ButtonLink variant="primary" href={catalogPath()}>
                Browse the catalog
              </ButtonLink>
            }
            aside={<NoteRows label="An example" rows={[{ id: 0, title: "A lesson you like", href: "/", course: "Its course", when: "written just now", text: "What you want to remember." }]} />}
          />
        )}
      </Answers>
    </Page>
  );
}
