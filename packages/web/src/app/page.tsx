import { CourseCard } from "@patria/platform-kit/parts/course-card";
import { CourseGrid } from "@patria/platform-kit/parts/course-grid";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Pagination } from "@patria/platform-kit/parts/pagination";
import { Row } from "@patria/platform-kit/parts/row";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Text } from "@patria/platform-kit/parts/text";
import { TopicFilter } from "@patria/platform-kit/parts/topic-filter";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { catalogPath, coursePath } from "@/address";
import { cleanSearch, listPublished } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { listTopics } from "@/server/topics";
import { siteName } from "@/site";
import { coverKind } from "./cover";

// Read on every visit, so a change by an admin shows at once.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const topicsOnce = cache(listTopics);
// The tags and the page need the same list, so it is asked for once.
const listOnce = cache((topicId: number | undefined, search: string, page: number) => listPublished({ topicId, search, page }));

/** What the address asks for. Of a value sent twice, the first one counts. A topic the filter doesn't have is a 404. */
async function asked({ searchParams }: Props) {
  const [query, topics] = await Promise.all([searchParams, topicsOnce()]);
  const [topicId, words = "", number] = [query.topic, query.q, query.page].map((value) => (Array.isArray(value) ? value[0] : value));
  const topic = topics.find((each) => String(each.id) === topicId);
  if (topicId !== undefined && !topic) notFound();
  return { topics, topic, q: cleanSearch(words), page: Number(number) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { topic, q, page } = await asked(props);
  const list = await listOnce(topic?.id, q, page);
  // Decision 9: a topic's number and a page are addresses that last, a search is only a question, so its one address has no words.
  const tags = await pageTags({
    path: catalogPath({ topic: topic?.id, page: q ? 1 : list.page }),
    title: topic && `${topic.name} courses`,
    description: topic ? `${topic.name} courses on ${siteName}. Free, and reading needs no account.` : "Free courses, written by members of Patria Developer. Reading needs no account.",
  });
  // What someone searched for names the tab, but never a link preview: anyone could put their own words in one.
  return q ? { ...tags, title: { absolute: `Search: ${q} · ${siteName}` } } : tags;
}

export default async function CatalogPage(props: Props) {
  const { topics, topic, q, page } = await asked(props);
  const list = await listOnce(topic?.id, q, page);
  // Nothing found may also mean there is nothing to find.
  const none = !list.total && (topic || q ? !(await listPublished()).total : true);
  return (
    <Page name="catalog">
      <PageHeader title="Catalog" description="Free courses, written by members of Patria Developer. Reading needs no account." />
      {none ? (
        <StateMessage kind="empty" title="No courses yet" description="The first ones will show up here." />
      ) : (
        <>
          <Row justify="between">
            <TopicFilter
              topics={[
                { label: "All", href: catalogPath({ q }), current: !topic },
                ...topics.map((each) => ({ label: each.name, href: catalogPath({ topic: each.id, q }), current: each.id === topic?.id })),
              ]}
            />
            <SearchBox defaultValue={q} keep={topic && { topic: String(topic.id) }} />
          </Row>
          {list.total ? (
            <>
              <CourseGrid>
                {list.courses.map((course) => (
                  <CourseCard
                    key={course.id}
                    href={coursePath(course)}
                    title={course.title}
                    description={course.description}
                    topic={course.topic.name}
                    level={course.level}
                    author={{ name: course.author }}
                    lessonCount={course.lessonCount}
                    cover={coverKind(course.cover)}
                  />
                ))}
              </CourseGrid>
              <Row justify="between">
                <Text size="sm" tone="muted">
                  {list.total === 1 ? "1 course" : `${list.total} courses`}
                </Text>
                <Pagination page={list.page} pageCount={list.pageCount} hrefFor={(to) => catalogPath({ topic: topic?.id, q, page: to })} />
              </Row>
            </>
          ) : q ? (
            <StateMessage
              kind="empty"
              title={topic ? `Nothing in ${topic.name} matches “${q}”` : `Nothing matches “${q}”`}
              description="Try a shorter or a different word."
              action={
                <ButtonLink href={topic ? catalogPath({ q }) : catalogPath()}>{topic ? "Search all topics" : "Clear search"}</ButtonLink>
              }
            />
          ) : (
            <StateMessage
              kind="empty"
              title={`No ${topic!.name} courses yet`}
              description="They show up here once a member publishes one."
              action={<ButtonLink href={catalogPath()}>Show all courses</ButtonLink>}
            />
          )}
        </>
      )}
    </Page>
  );
}
