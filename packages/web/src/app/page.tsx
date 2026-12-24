import { ButtonLink } from "@patria/platform-kit/parts/button";
import { CourseCard } from "@patria/platform-kit/parts/course-card";
import { CourseGrid } from "@patria/platform-kit/parts/course-grid";
import { FilterLayout, FilterRows } from "@patria/platform-kit/parts/filter-layout";
import { FilterList } from "@patria/platform-kit/parts/filter-list";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Pagination } from "@patria/platform-kit/parts/pagination";
import { QuickFilter } from "@patria/platform-kit/parts/quick-filter";
import { Row } from "@patria/platform-kit/parts/row";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Text } from "@patria/platform-kit/parts/text";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { catalogPath, coursePath, sorts, type Sort } from "@/address";
import { cleanSearch, countPublished, levels, listPublished, type Level } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { listTopics } from "@/server/topics";
import { siteLine, siteName } from "@/site";
import { coverKind } from "./cover";

// Read on every visit, so a change by an admin shows at once.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const topicsOnce = cache(listTopics);
// The tags and the page need the same list, so it is asked for once.
const listOnce = cache((topicId: number | undefined, level: Level | undefined, search: string, sort: Sort | undefined, page: number) => listPublished({ topicId, level, search, sort, page }));

const orders: Record<Sort, string> = { newest: "Newest", title: "A to Z", short: "Shortest" };

/**
 * What the address asks for. Of a value sent twice, the first one counts. A topic or a level that the filters don't have
 * is a 404. An order that doesn't exist is the usual one, because it hides no course.
 */
async function asked({ searchParams }: Props) {
  const [query, topics] = await Promise.all([searchParams, topicsOnce()]);
  const first = (name: string) => [query[name]].flat()[0];
  const topic = topics.find((each) => String(each.id) === first("topic"));
  const level = levels.find((each) => each.toLowerCase() === first("level"));
  if ((first("topic") !== undefined && !topic) || (first("level") !== undefined && !level)) notFound();
  const q = cleanSearch(first("q") ?? "");
  const sort = sorts.find((each) => each === first("sort") && (q || each !== "newest"));
  return { topics, topic, level, q, sort, page: Number(first("page")), which: [level, topic?.name].filter(Boolean).join(" ") };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { topic, level, q, sort, page, which } = await asked(props);
  const list = await listOnce(topic?.id, level, q, sort, page);
  // Decision 9: what is filtered and its pages are addresses that last. A search is only a question and an order only a
  // way to look, so their one address is without them.
  const tags = await pageTags({
    path: catalogPath({ topic: topic?.id, level, page: q || sort ? 1 : list.page }),
    title: which && `${which} courses`,
    description: which ? `${which} courses written by members of Patria Developer.` : siteLine,
  });
  // What someone searched for names the tab, but never a link preview: anyone could put their own words in one.
  return q ? { ...tags, title: { absolute: `Search: ${q} · ${siteName}` } } : tags;
}

export default async function CatalogPage(props: Props) {
  const { topics, topic, level, q, sort, page, which } = await asked(props);
  const [list, counts] = await Promise.all([listOnce(topic?.id, level, q, sort, page), countPublished(q)]);
  // Nothing found may also mean there is nothing to find.
  if (!list.total && !(counts.length || (q && (await listPublished()).total))) {
    return (
      <Page name="catalog">
        <PageHeader title="Catalog" description={siteLine} />
        <StateMessage kind="empty" title="No courses yet" description="The first ones will show up here." />
      </Page>
    );
  }

  const now = { topic: topic?.id, level, q, sort };
  /** How many courses a choice would show, with the words and the other filter as they are. */
  const amount = (topicId?: number, at?: Level) =>
    counts.filter((each) => (!topicId || each.topicId === topicId) && (!at || each.level === at)).reduce((sum, each) => sum + each.courses, 0);
  const topicChoices = [
    { label: "All topics", href: catalogPath({ ...now, topic: undefined }), count: amount(undefined, level), current: !topic },
    ...topics.map(({ id, name }) => ({ label: name, href: catalogPath({ ...now, topic: id }), count: amount(id, level), current: id === topic?.id })),
  ];
  const levelChoices = [
    { label: "All levels", href: catalogPath({ ...now, level: undefined }), count: amount(topic?.id), current: !level },
    ...levels.map((each) => ({ label: each, href: catalogPath({ ...now, level: each }), count: amount(topic?.id, each), current: each === level })),
  ];
  const orderChoices = [
    { label: q ? "Closest" : orders.newest, href: catalogPath({ ...now, sort: undefined }), current: !sort },
    ...sorts.filter((each) => q || each !== "newest").map((each) => ({ label: orders[each], href: catalogPath({ ...now, sort: each }), current: each === sort })),
  ];

  return (
    <FilterLayout
      filters={
        <>
          <FilterList label="Topics" choices={topicChoices} />
          <FilterList label="Levels" choices={levelChoices} />
        </>
      }
    >
      <Page name="catalog">
        <PageHeader
          title="Catalog"
          description={siteLine}
          action={<SearchBox defaultValue={q} keep={{ ...(topic && { topic: String(topic.id) }), ...(level && { level: level.toLowerCase() }), ...(sort && { sort }) }} />}
        />
        <FilterRows>
          <QuickFilter label="Topics" choices={topicChoices.map(({ count, ...each }) => each)} />
          <QuickFilter label="Levels" choices={levelChoices.map(({ count, ...each }) => each)} />
        </FilterRows>
        {list.total ? (
          <>
            <Row justify="between">
              <Row gap="md">
                <Text size="sm" tone="muted">
                  {list.total === 1 ? "1 course" : `${list.total} courses`}
                </Text>
                {(which || q) && (
                  <Text as="span" size="sm">
                    <TextLink href={catalogPath({ sort })}>{!q ? "Clear filters" : which ? "Clear search and filters" : "Clear search"}</TextLink>
                  </Text>
                )}
              </Row>
              <QuickFilter label="Order" choices={orderChoices} />
            </Row>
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
            <Row justify="end">
              <Pagination page={list.page} pageCount={list.pageCount} hrefFor={(to) => catalogPath({ ...now, page: to })} />
            </Row>
          </>
        ) : q ? (
          <StateMessage
            kind="empty"
            title={which ? `No ${which} courses match “${q}”` : `Nothing matches “${q}”`}
            description="Try a shorter or a different word."
            action={<ButtonLink href={which ? catalogPath({ q, sort }) : catalogPath()}>{which ? "Search all courses" : "Clear search"}</ButtonLink>}
          />
        ) : (
          <StateMessage
            kind="empty"
            title={`No ${which} courses yet`}
            description="They show up here once a member publishes one."
            action={<ButtonLink href={catalogPath()}>Show all courses</ButtonLink>}
          />
        )}
      </Page>
    </FilterLayout>
  );
}
