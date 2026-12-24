import { Badge } from "@patria/platform-kit/parts/badge";
import { ItemList } from "@patria/platform-kit/parts/item-list";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Pagination } from "@patria/platform-kit/parts/pagination";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { Section } from "@patria/platform-kit/parts/section";
import { Split } from "@patria/platform-kit/parts/split";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Toaster } from "@patria/platform-kit/parts/toast";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { coursePath } from "@/address";
import { ago } from "@/ago";
import { cleanSearch } from "@/server/courses";
import { allTopics, newestCourses, takenOffCourses } from "@/server/admin";
import { memberOrSignIn } from "@/server/member";
import { AddTopic, AllowAgain, TopicActions, Unpublish } from "./actions";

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

  return (
    <Page name="admin" width="medium">
      {/* The header has its own for signing out, so this one needs another name. */}
      <Toaster label="Admin notifications">
        <PageHeader title="Admin" description="What members published, and the topics they can pick." />

        <Split
          side={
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
          }
        >
          <Section title="Newest courses" action={(q || newest.courses.length > 0) && <SearchBox action="/admin" defaultValue={q} label="Search title or author" keep={takenOff.page > 1 ? { off: String(takenOff.page) } : undefined} />}>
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
            ) : q ? (
              <StateMessage kind="empty" headingLevel={3} title={`No published course matches “${q}”`} description="Try a shorter or a different word." action={<ButtonLink href={adminPath("", 1, takenOff.page)}>Clear search</ButtonLink>} />
            ) : (
              <StateMessage kind="empty" headingLevel={3} title="No published courses" description="They show up here when a member publishes one." />
            )}
            <Pagination label="Pages of the newest courses" page={newest.page} pageCount={newest.pageCount} hrefFor={(to) => adminPath(q, to, takenOff.page)} />
          </Section>

          <Section id="taken-off" title="Taken off by an admin" description="Their authors can still change them, but not publish them. “Allow again” lets the author publish.">
            {takenOff.courses.length ? (
              <ItemList
                label="Taken off by an admin"
                items={takenOff.courses.map((course) => ({
                  id: course.id,
                  title: course.title,
                  meta: `By ${course.author} · taken off ${ago(course.takenOffAt!, now)}`,
                  actions: <AllowAgain id={course.id} title={course.title} />,
                }))}
              />
            ) : (
              <StateMessage kind="empty" headingLevel={3} title="Nothing is taken off" description="A course that an admin unpublishes shows up here, until an admin allows it again." />
            )}
            <Pagination label="Pages of courses that were taken off" page={takenOff.page} pageCount={takenOff.pageCount} hrefFor={(to) => adminPath(q, newest.page, to, "#taken-off")} />
          </Section>
        </Split>
      </Toaster>
    </Page>
  );
}
