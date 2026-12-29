import { Alert } from "@patria/platform-kit/parts/alert";
import { ApplicationText } from "@patria/platform-kit/parts/application-text";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { Row } from "@patria/platform-kit/parts/row";
import { Section } from "@patria/platform-kit/parts/section";
import type { Metadata } from "next";
import { ago } from "@/ago";
import { myApplication, type MyApplication } from "@/server/applications";
import { memberOrSignIn } from "@/server/member";
import { isMentor, mayApply } from "@/server/permissions";
import { shownAddress } from "@/web-address";
import { mentorsPath } from "../admin/address";
import { ApplicationForm } from "./application-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Become a mentor", robots: { index: false, follow: false } };

export default async function BecomeAMentorPage() {
  const member = await memberOrSignIn("/become-a-mentor");
  const sent = await myApplication(member);
  return (
    <Page name="become-a-mentor" width="narrow">
      {isMentor(member) ? <Already sent={sent} /> : !mayApply(member) ? <Admins name={member.name} /> : sent?.status === "pending" ? <Waiting sent={sent} /> : <Asking memberId={member.id} sent={sent} />}
    </Page>
  );
}

function Already({ sent }: { sent?: MyApplication }) {
  return (
    <>
      <PageHeader title="You're a mentor" description="You can write courses and publish them. Readers see your name on them, and a page about you once you make one." />
      {sent?.status === "approved" && sent.note && <Alert title="A note from an admin">{sent.note}</Alert>}
      <Row>
        <ButtonLink href="/my-courses/new" variant="primary">
          Write a course
        </ButtonLink>
        <ButtonLink href="/my-mentorship/profile">My mentor page</ButtonLink>
        <ButtonLink href="/my-courses">Go to my courses</ButtonLink>
      </Row>
    </>
  );
}

function Admins({ name }: { name: string }) {
  return (
    <>
      <PageHeader title="Admins don't ask" description="An admin says who is a mentor, so you can give yourself the role." />
      <Row>
        <ButtonLink href={mentorsPath({ q: name })} variant="primary">
          Find yourself in the list
        </ButtonLink>
      </Row>
    </>
  );
}

function Waiting({ sent }: { sent: MyApplication }) {
  return (
    <>
      <PageHeader title="Your application is waiting" description={`You sent it ${ago(sent.sentAt)}. An admin reads it, and the answer shows on this page. We don't send mail about it.`} />
      <Section title="What you sent">
        <Sent {...sent} />
      </Section>
    </>
  );
}

const Sent = ({ headline, bio, expertise, portfolioUrl }: MyApplication) => (
  <ApplicationText headline={headline} bio={bio} expertise={expertise} link={portfolioUrl ? { href: portfolioUrl, label: shownAddress(portfolioUrl) } : undefined} />
);

function Asking({ memberId, sent }: { memberId: string; sent?: MyApplication }) {
  const declined = sent?.status === "declined";
  return (
    <>
      <PageHeader
        title="Become a mentor"
        description={
          declined
            ? "You can change what you wrote and send it again. An admin reads it, and the answer shows on this page."
            : "Mentors write courses. Tell us who you are and what you know. An admin reads it, and the answer shows on this page."
        }
      />
      {declined && <Alert title={`An admin declined your application ${ago(sent.answeredAt!)}.`}>{sent.note ? `Their note: “${sent.note}”` : "They wrote no note."}</Alert>}
      <ApplicationForm memberId={memberId} before={sent && { headline: sent.headline, bio: sent.bio, expertise: sent.expertise, portfolioUrl: sent.portfolioUrl }} />
    </>
  );
}
