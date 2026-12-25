import { AdminDesk, DeskSection } from "@patria/platform-kit/parts/admin-desk";
import { AnswerLine, Answers } from "@patria/platform-kit/parts/answer-line";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { CourseRows } from "@patria/platform-kit/parts/course-rows";
import { Moving } from "@patria/platform-kit/parts/moving";
import { Page } from "@patria/platform-kit/parts/page";
import { Pagination } from "@patria/platform-kit/parts/pagination";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { Stack } from "@patria/platform-kit/parts/stack";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Text } from "@patria/platform-kit/parts/text";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { coursePath } from "@/address";
import { ago } from "@/ago";
import { cleanSearch } from "@/server/courses";
import { allTopics, newestCourses, takenOffCourses } from "@/server/admin";
import { memberOrSignIn } from "@/server/member";
import { coverKind } from "../cover";
import { AddTopic, AllowAgain, TakeOff, Topics } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ page?: string | string[]; off?: string | string[]; q?: string | string[] }> };

const numberIn = (value?: string | string[]) => Number(Array.isArray(value) ? value[0] : value);
/** Each list has its own pages, and turning one leaves the other where it is. */
function adminPath(q: string, page: number, off: number, part = "") {
  const asked = new URLSearchParams();
  if (q) asked.set("q", q);
  if (page > 1) asked.set("page", String(page));
  if (off > 1) asked.set("off", String(off));
  return `/admin${asked.size ? `?${asked}` : ""}${part}`;
}

// No loading.tsx and no <Suspense> above this page: with one, a refusal would be answered with status 200.
export default async function AdminPage({ searchParams }: Props) {
  const member = await memberOrSignIn("/admin");
  if (!member.isAdmin) forbidden();
  const { page, off, q: words } = await searchParams;
  const q = cleanSearch([words].flat()[0] ?? "");
  const [newest, takenOff, topics] = await Promise.all([newestCourses(member, numberIn(page), q), takenOffCourses(member, numberIn(off)), allTopics(member)]);
  const now = new Date();
  type Row = (typeof newest.courses)[number];
  const row = (course: Row) => ({ id: course.id, title: course.title, author: course.author, cover: coverKind(course.cover), picture: course.picture ?? undefined });
  const named = newest.courses.length + takenOff.courses.length <= 100;

  return (
    <Page name="admin" width="wide" gap="md">
      <Answers>
        <AdminDesk
          title="Admin"
          find={<SearchBox action="/admin" defaultValue={q} label="Search title or author" keep={takenOff.page > 1 ? { off: String(takenOff.page) } : undefined} />}
          answer={<AnswerLine />}
          jump={[
            { href: "#published", label: "Published" },
            { href: "#taken-off", label: "Taken off" },
            { href: "#topics", label: "Topics", count: topics.length },
          ]}
          first={
            <Moving>
              <DeskSection id="published" title="Published courses">
                <CourseRows
                  label="Published courses"
                  named={named}
                  rows={newest.courses.map((course) => ({
                    ...row(course),
                    href: coursePath(course),
                    topic: course.topic.name,
                    when: `published ${ago(course.publishedAt!, now)}`,
                    actions: <TakeOff id={course.id} title={course.title} author={course.author} />,
                  }))}
                />
                {!newest.courses.length &&
                  (q ? (
                    <StateMessage kind="empty" headingLevel={3} title={`No published course matches “${q}”`} description="Try a shorter or a different word." action={<ButtonLink href={adminPath("", 1, takenOff.page)}>Clear search</ButtonLink>} />
                  ) : (
                    <StateMessage kind="empty" headingLevel={3} title="No published courses" description="They show up here when a member publishes one." />
                  ))}
                <Pagination label="Pages of the published courses" page={newest.page} pageCount={newest.pageCount} hrefFor={(to) => adminPath(q, to, takenOff.page)} />
              </DeskSection>
            </Moving>
          }
          second={
            <Moving>
              <DeskSection id="taken-off" title="Taken off by an admin" note="Their authors can change them, but publish them again only after you allow it.">
                <CourseRows
                  label="Taken off by an admin"
                  named={named}
                  rows={takenOff.courses.map((course) => ({
                    ...row(course),
                    when: `taken off ${ago(course.takenOffAt!, now)}`,
                    actions: <AllowAgain id={course.id} title={course.title} author={course.author} />,
                  }))}
                />
                {!takenOff.courses.length && <Text tone="muted">Nothing is taken off.</Text>}
                <Pagination label="Pages of courses that were taken off" page={takenOff.page} pageCount={takenOff.pageCount} hrefFor={(to) => adminPath(q, newest.page, to, "#taken-off")} />
              </DeskSection>
            </Moving>
          }
          third={
            <DeskSection id="topics" title="Topics" count={String(topics.length)} note="A hidden topic can't be picked and isn't in the catalog's filter. Its courses stay published.">
              <Stack>
                <Topics topics={topics} />
                <AddTopic />
              </Stack>
            </DeskSection>
          }
        />
      </Answers>
    </Page>
  );
}
