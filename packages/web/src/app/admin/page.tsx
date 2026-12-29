import { AdminDesk, DeskSection } from "@patria/platform-kit/parts/admin-desk";
import { AnswerLine, Answers } from "@patria/platform-kit/parts/answer-line";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { CourseRows } from "@patria/platform-kit/parts/course-rows";
import { Moving } from "@patria/platform-kit/parts/moving";
import { Page } from "@patria/platform-kit/parts/page";
import { QuickFilter } from "@patria/platform-kit/parts/quick-filter";
import { Stack } from "@patria/platform-kit/parts/stack";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Text } from "@patria/platform-kit/parts/text";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { coursePath } from "@/address";
import { ago } from "@/ago";
import { cleanSearch } from "@/server/courses";
import { adminCourses, adminOrders, allTopics, howManyWait, perAdminPage } from "@/server/admin";
import { memberOrSignIn } from "@/server/member";
import { coverKind } from "../cover";
import { AddTopic, AllowAgain, TakeOff, Topics } from "./actions";
import { adminPages, adminPath } from "./address";
import { Find } from "./find";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

type Asked = string | string[] | undefined;
type Props = { searchParams: Promise<{ q?: Asked; sort?: Asked; more?: Asked; off?: Asked }> };

const first = (value: Asked) => [value].flat()[0];

// No loading.tsx and no <Suspense> above this page: with one, a refusal would be answered with status 200.
export default async function AdminPage({ searchParams }: Props) {
  const member = await memberOrSignIn("/admin");
  if (!member.isAdmin) forbidden();
  const asked = await searchParams;
  const q = cleanSearch(first(asked.q) ?? "");
  const sort = adminOrders.find((order) => order === first(asked.sort)) ?? "newest";
  const [published, takenOff, topics, waiting] = await Promise.all([
    adminCourses(member, "published", { search: q, order: sort, steps: Number(first(asked.more)) }),
    adminCourses(member, "taken-off", { search: q, order: sort, steps: Number(first(asked.off)) }),
    allTopics(member),
    howManyWait(member),
  ]);
  const now = new Date();
  type List = typeof published;
  const row = (course: List["courses"][number]) => ({ id: course.id, title: course.title, author: course.author, cover: coverKind(course.cover), picture: course.picture ?? undefined });
  const named = published.courses.length + takenOff.courses.length <= 100;
  const count = ({ found, total }: List) => (q ? `${found} of ${total}` : String(total));
  /** Under a list that has more than one step: how many are shown, and the link to the next step. */
  const more = ({ courses, found }: List, href: string) =>
    found > perAdminPage
      ? { shown: `Showing ${courses.length} of ${found}`, next: courses.length < found ? { href, label: `Show ${Math.min(perAdminPage, found - courses.length)} more` } : undefined }
      : undefined;

  return (
    <Page name="admin" width="wide" gap="md">
      <QuickFilter label="Admin pages" choices={adminPages("courses", waiting)} />
      <Answers>
        <AdminDesk
          title="Admin"
          find={<Find search={q} order={sort} />}
          answer={<AnswerLine />}
          jump={[
            { href: "#published", label: "Published", count: published.found },
            { href: "#taken-off", label: "Taken off", count: takenOff.found },
            { href: "#topics", label: "Topics", count: topics.length },
          ]}
          first={
            <Moving>
              <DeskSection id="published" title="Published courses" count={count(published)}>
                <CourseRows
                  label="Published courses"
                  named={named}
                  more={more(published, adminPath({ q, sort, more: published.steps + 1, off: takenOff.steps }))}
                  rows={published.courses.map((course) => ({
                    ...row(course),
                    href: coursePath(course),
                    topic: course.topic.name,
                    when: `published ${ago(course.publishedAt!, now)}`,
                    actions: <TakeOff id={course.id} title={course.title} author={course.author} />,
                  }))}
                />
                {!published.courses.length &&
                  (q ? (
                    <StateMessage kind="empty" headingLevel={3} title={`No published course matches “${q}”`} description="Try a shorter or a different word." action={<ButtonLink href={adminPath({ sort })}>Clear search</ButtonLink>} />
                  ) : (
                    <StateMessage kind="empty" headingLevel={3} title="No published courses" description="They show up here when a member publishes one." />
                  ))}
              </DeskSection>
            </Moving>
          }
          second={
            <Moving>
              <DeskSection id="taken-off" title="Taken off by an admin" count={count(takenOff)} note="Their authors can change them, but publish them again only after you allow it.">
                <CourseRows
                  label="Taken off by an admin"
                  named={named}
                  more={more(takenOff, adminPath({ q, sort, more: published.steps, off: takenOff.steps + 1 }))}
                  rows={takenOff.courses.map((course) => ({
                    ...row(course),
                    when: `taken off ${ago(course.takenOffAt!, now)}`,
                    actions: <AllowAgain id={course.id} title={course.title} author={course.author} />,
                  }))}
                />
                {!takenOff.courses.length && <Text tone="muted">{q ? `No course that was taken off matches “${q}”.` : "Nothing is taken off."}</Text>}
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
