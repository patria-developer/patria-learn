import { Badge } from "@patria/platform-kit/parts/badge";
import { ItemList } from "@patria/platform-kit/parts/item-list";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Pagination } from "@patria/platform-kit/parts/pagination";
import { Section } from "@patria/platform-kit/parts/section";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Toaster } from "@patria/platform-kit/parts/toast";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { coursePath } from "@/address";
import { ago } from "@/ago";
import { allTopics, newestCourses, takenOffCourses } from "@/server/admin";
import { memberOrSignIn } from "@/server/member";
import { AddTopic, AllowAgain, TopicActions, Unpublish } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ page?: string | string[] }> };

// No loading.tsx and no <Suspense> above this page: with one, a refusal would be answered with status 200.
export default async function AdminPage({ searchParams }: Props) {
  const member = await memberOrSignIn("/admin");
  if (!member.isAdmin) forbidden();
  const { page } = await searchParams;
  const [newest, takenOff, topics] = await Promise.all([newestCourses(member, Number(Array.isArray(page) ? page[0] : page)), takenOffCourses(member), allTopics(member)]);
  const now = new Date();

  return (
    <Page name="admin" width="narrow" gap="xl">
      {/* The header has its own for signing out, so this one needs another name. */}
      <Toaster label="Admin notifications">
        <PageHeader title="Admin" description="What members published, and the topics they can pick." />

        <Section title="Newest courses" description="Published courses, the newest first.">
          {newest.courses.length ? (
            <ItemList
              label="Newest courses"
              items={newest.courses.map((course) => ({
                id: course.id,
                title: course.title,
                href: coursePath(course),
                meta: `By ${course.author} · published ${ago(course.publishedAt!, now)}`,
                actions: <Unpublish id={course.id} title={course.title} />,
              }))}
            />
          ) : (
            <StateMessage kind="empty" headingLevel={3} title="No published courses" description="They show up here when a member publishes one." />
          )}
          <Pagination page={newest.page} pageCount={newest.pageCount} hrefFor={(to) => (to > 1 ? `/admin?page=${to}` : "/admin")} />
        </Section>

        <Section title="Taken off by an admin" description="Their authors can still change them, but not publish them. “Allow again” lets the author publish.">
          {takenOff.length ? (
            <ItemList
              label="Taken off by an admin"
              items={takenOff.map((course) => ({
                id: course.id,
                title: course.title,
                meta: `By ${course.author} · taken off ${ago(course.takenOffAt!, now)}`,
                actions: <AllowAgain id={course.id} title={course.title} />,
              }))}
            />
          ) : (
            <StateMessage kind="empty" headingLevel={3} title="Nothing is taken off" description="A course that an admin unpublishes shows up here, until an admin allows it again." />
          )}
        </Section>

        <Section title="Topics" description="A hidden topic can't be picked and isn't in the catalog's filter. Its courses stay published.">
          <ItemList
            label="Topics"
            items={topics.map((topic) => ({
              id: topic.id,
              title: topic.name,
              badges: topic.hidden && <Badge tone="muted">Hidden</Badge>,
              meta: topic.courses === 1 ? "1 published course" : `${topic.courses} published courses`,
              actions: <TopicActions id={topic.id} name={topic.name} hidden={topic.hidden} />,
            }))}
          />
          <AddTopic />
        </Section>
      </Toaster>
    </Page>
  );
}
