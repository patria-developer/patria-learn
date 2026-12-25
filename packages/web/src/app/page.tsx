import { ButtonLink } from "@patria/platform-kit/parts/button";
import { CourseCard } from "@patria/platform-kit/parts/course-card";
import { CourseGrid } from "@patria/platform-kit/parts/course-grid";
import { FilterBar } from "@patria/platform-kit/parts/filter-bar";
import { FrontTable } from "@patria/platform-kit/parts/front-table";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Pagination } from "@patria/platform-kit/parts/pagination";
import { PickMenu } from "@patria/platform-kit/parts/pick-menu";
import { QuickFilter } from "@patria/platform-kit/parts/quick-filter";
import { HiddenTitle, NothingFound, ResultsHeader } from "@patria/platform-kit/parts/results";
import { Row } from "@patria/platform-kit/parts/row";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { Invite, Shelf, Shelves } from "@patria/platform-kit/parts/shelf";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { ViewSwitch } from "@patria/platform-kit/parts/view-switch";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { authorFrom, catalogPath, coursePath, lessonPath, sorts, type Sort } from "@/address";
import { catalogFront, cleanSearch, countPublished, levels, listPublished, publishedAuthor, wordsOf, type Level } from "@/server/courses";
import { pageTags } from "@/server/link-tags";
import { listTopics } from "@/server/topics";
import { siteLine, siteName } from "@/site";
import { coverKind } from "./cover";

// Read on every visit, so a change by an admin shows at once.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type Listed = Awaited<ReturnType<typeof listPublished>>["courses"][number];

const topicsOnce = cache(listTopics);
const authorOnce = cache(publishedAuthor);
// The tags and the page need the same list, so it is asked for once.
const listOnce = cache((author: string | undefined, topicId: number | undefined, level: Level | undefined, search: string, sort: Sort | undefined, page: number) =>
  listPublished({ author, topicId, level, search, sort, page }),
);

const orders: Record<Sort, string> = { newest: "Newest first", title: "Title, A to Z", short: "Shortest first" };
const counted = (count: number, word = "course") => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * What the address asks for. Of a value sent twice, the first one counts. A topic or a level that the filters don't have,
 * and a member without a published course, is a 404. An order that doesn't exist is the usual one, because it hides no
 * course.
 */
async function asked({ searchParams }: Props) {
  const [query, topics] = await Promise.all([searchParams, topicsOnce()]);
  const first = (name: string) => [query[name]].flat()[0];
  const topic = topics.find((each) => String(each.id) === first("topic"));
  const level = levels.find((each) => each.toLowerCase() === first("level"));
  if ((first("topic") !== undefined && !topic) || (first("level") !== undefined && !level)) notFound();
  const id = authorFrom(first("author"));
  const author = id ? await authorOnce(id) : undefined;
  if (first("author") !== undefined && !author) notFound();
  const q = cleanSearch(first("q") ?? "");
  const sort = sorts.find((each) => each === first("sort") && (q || each !== "newest"));
  const page = Number(first("page"));
  // Nothing asked: the front table and the shelves. A page number still shows that page of the whole list.
  const front = !topic && !level && !author && !q && !sort && !(Number.isInteger(page) && page > 1);
  return { topics, topic, level, author, q, sort, page, front, which: [level, topic?.name].filter(Boolean).join(" ") };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { topic, level, author, q, sort, page, front, which } = await asked(props);
  const shown = front ? 1 : (await listOnce(author?.id, topic?.id, level, q, sort, page)).page;
  const whose = author && `${which ? `${which} courses` : "Courses"} by ${author.name}`;
  // Decision 9: what is filtered and its pages are addresses that last. A search is only a question and an order only a
  // way to look, so their one address is without them.
  const tags = await pageTags({
    path: catalogPath({ author: author?.id, topic: topic?.id, level, page: q || sort ? 1 : shown }),
    title: whose ?? (which && `${which} courses`),
    description: whose ? `${whose}, on ${siteName}.` : which ? `${which} courses written by members of Patria Developer.` : siteLine,
  });
  // What someone searched for names the tab, but never a link preview: anyone could put their own words in one.
  return q ? { ...tags, title: { absolute: `Search: ${q} · ${siteName}` } } : tags;
}

const authorOf = (course: { author: string; authorId: string | null }) => ({ name: course.author, href: course.authorId ? catalogPath({ author: course.authorId }) : undefined });

/** A card of a shelf or of the list. */
function card(course: Listed, { shelf, words = [] }: { shelf?: string; words?: string[] } = {}) {
  return (
    <CourseCard
      key={course.id}
      href={coursePath(course)}
      title={course.title}
      description={course.description}
      // On a shelf the heading says it, and a course of a hidden topic stands under "Other".
      topic={shelf ?? course.topic.name}
      topicSaid={shelf !== undefined}
      level={course.level}
      author={authorOf(course)}
      lessonCount={course.lessonCount}
      cover={coverKind(course.cover)}
      picture={course.picture}
      seed={course.id}
      transitionName={`course-${course.id}`}
      // The titles of the list come under a heading that says what the list is.
      headingLevel={3}
      match={course.lesson && { ...course.lesson, words }}
    />
  );
}

export default async function CatalogPage(props: Props) {
  const { topics, topic, level, author, q, sort, page, front, which } = await asked(props);
  const [list, shelves, counts] = await Promise.all([
    front ? undefined : listOnce(author?.id, topic?.id, level, q, sort, page),
    front ? catalogFront() : undefined,
    countPublished(q, author?.id),
  ]);
  // Nothing found may also mean there is nothing to find.
  if (!counts.length && !(q && (await countPublished()).length)) {
    return (
      <Page name="catalog">
        <PageHeader title="Catalog" description={siteLine} />
        <StateMessage kind="empty" title="No courses yet" description="The first ones will show up here." />
      </Page>
    );
  }

  const now = { author: author?.id, topic: topic?.id, level, q, sort };
  /** How many courses a choice would show, with the words and the other filters as they are. */
  const amount = (from: typeof counts, topicId?: number, at?: Level) =>
    from.filter((each) => (!topicId || each.topicId === topicId) && (!at || each.level === at)).reduce((sum, each) => sum + each.courses, 0);
  const topicChoices = [
    { label: "All topics", href: catalogPath({ ...now, topic: undefined }), count: amount(counts, undefined, level), current: !topic },
    ...topics.map(({ id, name }) => ({ label: name, href: catalogPath({ ...now, topic: id }), count: amount(counts, id, level), current: id === topic?.id })),
  ];
  const levelChoices = [
    { label: "All levels", href: catalogPath({ ...now, level: undefined }), count: amount(counts, topic?.id), current: !level },
    ...levels.map((each) => ({ label: each, href: catalogPath({ ...now, level: each }), count: amount(counts, topic?.id, each), current: each === level })),
  ];
  const orderChoices = [
    { label: q ? "Closest first" : orders.newest, href: catalogPath({ ...now, sort: undefined }), current: !sort },
    ...sorts.filter((each) => q || each !== "newest").map((each) => ({ label: orders[each], href: catalogPath({ ...now, sort: each }), current: each === sort })),
  ];

  return (
    <Page name="catalog" width="full" gap="sm">
      {/* The one title of the page: the front table and the shelves already show the eye what it is. */}
      <HiddenTitle title="Catalog" />
      {/* The search box stands here until the header has one. */}
      <Row justify="end">
        <SearchBox
          defaultValue={q}
          keep={{ ...(author && { author: author.id }), ...(topic && { topic: String(topic.id) }), ...(level && { level: level.toLowerCase() }), ...(sort && { sort }) }}
        />
      </Row>
      {shelves?.front && (
        <FrontTable
          course={{
            ...shelves.front,
            href: coursePath(shelves.front),
            topic: shelves.front.topic.name,
            author: authorOf(shelves.front),
            chapters: shelves.front.chapters.map((chapter) => ({ ...chapter, lessons: chapter.lessons.map((lesson) => ({ ...lesson, href: lessonPath(shelves.front!, lesson) })) })),
          }}
          alsoNew={shelves.alsoNew.map((course) => ({ ...course, href: coursePath(course), author: authorOf(course), cover: coverKind(course.cover) }))}
        />
      )}
      <FilterBar
        topics={<QuickFilter label="Topics" choices={topicChoices} />}
        picks={
          <>
            <PickMenu label="Level" listLabel="Levels" choices={levelChoices} />
            <PickMenu label="Order" listLabel="Order" choices={orderChoices} />
            <ViewSwitch />
          </>
        }
      />
      {shelves && (
        <Shelves>
          {shelves.shelves.map(({ topic: of, courses, total, inTopic }) => {
            const name = of?.name ?? "More courses";
            return (
              <Shelf
                key={of?.id ?? "more"}
                title={name}
                count={total ? counted(total) : undefined}
                all={of && inTopic > courses.length ? { label: `All ${inTopic}`, href: catalogPath({ topic: of.id }) } : undefined}
                cards={courses.length || 1}
              >
                {courses.length ? (
                  <CourseGrid>{courses.map((course) => card(course, { shelf: of?.name }))}</CourseGrid>
                ) : (
                  <Invite message={`Nobody has written a ${name} course yet.`} action={{ label: "Write the first one", href: "/my-courses/new" }} />
                )}
              </Shelf>
            );
          })}
        </Shelves>
      )}
      {list && (list.total ? <Found {...{ list, topics, topic, level, author, q, sort, counts, now }} /> : <Nothing {...{ topic, level, author, q, sort, which, counts, now }} />)}
    </Page>
  );
}

type Asked = Awaited<ReturnType<typeof asked>>;
type Shown = Pick<Asked, "topic" | "level" | "author" | "q" | "sort"> & {
  counts: Awaited<ReturnType<typeof countPublished>>;
  now: Parameters<typeof catalogPath>[0];
};

/** The list, a page at a time, under a line that says what it is. */
function Found({ list, topics, topic, level, author, q, counts, now }: Shown & { list: Awaited<ReturnType<typeof listPublished>>; topics: Asked["topics"] }) {
  const words = wordsOf(q);
  const what = `${counted(list.total, level ? `${level} course` : "course")}${topic ? ` in ${topic.name}` : ""}`;
  const asking = q ? ` for “${q}”` : "";
  // A member's courses open under their name, with the topics they write in.
  const writesIn = () => {
    const ids = new Set(counts.filter((each) => !level || each.level === level).map((each) => each.topicId));
    const names = topics.filter((each) => ids.has(each.id)).map((each) => each.name);
    return !topic && names.length ? ` in ${new Intl.ListFormat("en").format(names)}` : "";
  };
  const back = q || author || level ? { label: topic ? `Show all ${topic.name} courses` : "Show all courses", href: topic ? catalogPath({ topic: topic.id, sort: now?.sort }) : catalogPath() } : undefined;
  return (
    <>
      <ResultsHeader title={author ? author.name : `${what}${asking}`} member={author && { line: `${what}${writesIn()}${asking}` }} back={back} />
      <CourseGrid>{list.courses.map((course) => card(course, { words }))}</CourseGrid>
      <Row justify="end">
        <Pagination page={list.page} pageCount={list.pageCount} hrefFor={(to) => catalogPath({ ...now, page: to })} />
      </Row>
    </>
  );
}

/** An empty result says what was asked, and offers the way out. */
async function Nothing({ topic, level, author, q, sort, which, counts, now }: Shown & { which: string }) {
  const narrowed = topic || level || author;
  // A topic nobody has written in keeps its invitation.
  if (topic && !q && !level && !author && !counts.some((each) => each.topicId === topic.id)) {
    return (
      <NothingFound
        message={`Nobody has written a ${topic.name} course yet.`}
        actions={
          <>
            <ButtonLink href="/my-courses/new">Write the first one</ButtonLink>
            <ButtonLink href={catalogPath()}>Show all courses</ButtonLink>
          </>
        }
      />
    );
  }
  if (!q) {
    return <NothingFound message={`No ${which ? `${which} courses` : "courses"}${author ? ` by ${author.name}` : ""} yet.`} actions={<ButtonLink href={catalogPath()}>Show all courses</ButtonLink>} />;
  }
  // A search inside one topic, level or member that finds nothing says how many it finds everywhere.
  const everywhere = narrowed ? (await countPublished(q)).reduce((sum, each) => sum + each.courses, 0) : 0;
  return (
    <NothingFound
      message={`No course or lesson matches “${q}”${narrowed ? " here" : ""}.`}
      actions={
        <>
          {everywhere > 0 && (
            <ButtonLink variant="primary" href={catalogPath({ q, sort })}>
              {`Search all topics: ${counted(everywhere)}`}
            </ButtonLink>
          )}
          <ButtonLink href={catalogPath({ ...now, q: "" })}>Clear search</ButtonLink>
        </>
      }
    />
  );
}
