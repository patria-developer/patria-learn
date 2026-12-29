import { Page } from "@patria/platform-kit/parts/page";
import type { Metadata } from "next";
import { mentorPath } from "@/address";
import { myApplication } from "@/server/applications";
import { mentorOrRefused } from "@/server/member";
import { myMentorPage } from "@/server/mentors";
import { listTopics } from "@/server/topics";
import { zoneChoices } from "@/time-zone";
import { MentorForm } from "./mentor-form";
import type { Fields } from "./words";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My mentor page" };

export default async function MyMentorPage() {
  const member = await mentorOrRefused("/my-mentorship/profile");
  const [page, shown] = await Promise.all([myMentorPage(member), listTopics()]);
  // What they wrote when they asked is a start for the first time.
  const sent = page ? undefined : await myApplication(member);
  const fields: Fields = {
    headline: page?.headline ?? sent?.headline ?? "",
    bio: page?.bio ?? sent?.bio ?? "",
    languages: (page?.languages ?? []).map((language, at) => (at ? ` ${language}` : language)),
    topics: page?.topics.map(({ id }) => id) ?? [],
    timeZone: page?.timeZone ?? "",
    sessionMinutes: (page?.sessionMinutes as Fields["sessionMinutes"] | undefined) ?? 30,
    meetingUrl: page?.meetingUrl ?? "",
    bookingNote: page?.bookingNote ?? "",
    open: page?.open ?? false,
  };
  return (
    <Page name="my-mentor-page" width="narrow">
      <MentorForm
        memberId={member.id}
        page={fields}
        revision={page?.revision ?? 0}
        suspended={page?.suspended ?? false}
        fromApplication={sent !== undefined}
        path={mentorPath(member.id)}
        zones={zoneChoices(page?.timeZone)}
        // Also the ones of theirs that an admin hid since.
        topics={[...shown, ...(page?.topics ?? []).filter(({ id }) => !shown.some((topic) => topic.id === id))]}
      />
    </Page>
  );
}
