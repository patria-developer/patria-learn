import { AnswerLine, Answers } from "@patria/platform-kit/parts/answer-line";
import { ApplicationRows } from "@patria/platform-kit/parts/application-rows";
import { Badge } from "@patria/platform-kit/parts/badge";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { ItemList } from "@patria/platform-kit/parts/item-list";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { QuickFilter } from "@patria/platform-kit/parts/quick-filter";
import { Row } from "@patria/platform-kit/parts/row";
import { SearchBox } from "@patria/platform-kit/parts/search-box";
import { Section } from "@patria/platform-kit/parts/section";
import { Split } from "@patria/platform-kit/parts/split";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { Text } from "@patria/platform-kit/parts/text";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { catalogPath } from "@/address";
import { ago } from "@/ago";
import { adminMembers, perAdminPage, waitingApplications } from "@/server/admin";
import { cleanSearch } from "@/server/courses";
import { memberOrSignIn } from "@/server/member";
import { shownAddress } from "@/web-address";
import { adminPages, mentorsPath } from "../address";
import { AnswerButtons, RoleButton } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mentors, for admins", robots: { index: false, follow: false } };

type Asked = string | string[] | undefined;
type Props = { searchParams: Promise<{ q?: Asked; more?: Asked; waiting?: Asked }> };

const first = (value: Asked) => [value].flat()[0];

// No loading.tsx and no <Suspense> above this page: with one, a refusal would be answered with status 200.
export default async function MentorsPage({ searchParams }: Props) {
  const member = await memberOrSignIn("/admin/mentors");
  if (!member.isAdmin) forbidden();
  const asked = await searchParams;
  const q = cleanSearch(first(asked.q) ?? "");
  const [waiting, people] = await Promise.all([waitingApplications(member, Number(first(asked.waiting))), adminMembers(member, { search: q, steps: Number(first(asked.more)) })]);
  const now = new Date();

  return (
    <Page name="admin-mentors" width="medium" gap="md">
      <Answers>
        <QuickFilter label="Admin pages" choices={adminPages("mentors", waiting.found)} />
        <PageHeader title="Mentors" description="A mentor publishes courses without anyone checking them first, so look at who somebody is." />
        <AnswerLine />
        <Split
          side={
            <Section title={q ? "Members" : "Who is a mentor"} description="Search for any member to make them a mentor, or to take the role away.">
              <SearchBox action="/admin/mentors" label="Search members by name" defaultValue={q || undefined} />
              {people.members.length > 0 ? (
                <ItemList
                  label="Members"
                  items={people.members.map(({ id, name, role, joinedAt, published }) => ({
                    id,
                    title: name,
                    href: published ? catalogPath({ author: id }) : undefined,
                    badges: <Badge tone={role === "mentor" ? "secondary" : "muted"}>{role === "mentor" ? "Mentor" : "Student"}</Badge>,
                    meta: `Joined ${ago(joinedAt, now)} · ${published === 1 ? "1 published course" : `${published} published courses`}`,
                    actions: <RoleButton id={id} name={name} role={role} />,
                  }))}
                />
              ) : q ? (
                <StateMessage kind="empty" headingLevel={3} title={`No member matches “${q}”`} description="Try a shorter or a different part of the name." action={<ButtonLink href={mentorsPath({ waiting: waiting.steps })}>Clear search</ButtonLink>} />
              ) : (
                <Text tone="muted">Nobody is a mentor yet.</Text>
              )}
              <More shown={people.members.length} found={people.found} href={mentorsPath({ q, more: people.steps + 1, waiting: waiting.steps })} />
            </Section>
          }
        >
          <Section title="Waiting for an answer" description={waiting.found ? "Who asked first is on top." : undefined}>
            {waiting.applications.length > 0 ? (
              <ApplicationRows
                label="Applications"
                rows={waiting.applications.map(({ id, name, sentAt, portfolioUrl, ...written }) => ({
                  ...written,
                  id,
                  name,
                  when: `Asked ${ago(sentAt, now)}`,
                  link: portfolioUrl ? { href: portfolioUrl, label: shownAddress(portfolioUrl) } : undefined,
                  actions: <AnswerButtons id={id} name={name} />,
                }))}
              />
            ) : (
              <Text tone="muted">Nobody is waiting. When a student asks to become a mentor, it shows here.</Text>
            )}
            <More shown={waiting.applications.length} found={waiting.found} href={mentorsPath({ q, more: people.steps, waiting: waiting.steps + 1 })} />
          </Section>
        </Split>
      </Answers>
    </Page>
  );
}

/** Under a list that has more than one step: how many are shown, and the link to the next step. */
function More({ shown, found, href }: { shown: number; found: number; href: string }) {
  if (found <= perAdminPage) return null;
  return (
    <Row>
      {shown < found && <ButtonLink href={href}>{`Show ${Math.min(perAdminPage, found - shown)} more`}</ButtonLink>}
      <Text size="sm" tone="muted">{`Showing ${shown} of ${found}`}</Text>
    </Row>
  );
}
