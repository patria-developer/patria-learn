"use client";

import { Alert } from "@patria/platform-kit/parts/alert";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { CheckGroup } from "@patria/platform-kit/parts/check-group";
import { DoneNote } from "@patria/platform-kit/parts/done-note";
import { Field } from "@patria/platform-kit/parts/field";
import { Form } from "@patria/platform-kit/parts/form";
import { FormBar } from "@patria/platform-kit/parts/form-bar";
import { Hold } from "@patria/platform-kit/parts/hold";
import { Input } from "@patria/platform-kit/parts/input";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { RadioGroup } from "@patria/platform-kit/parts/radio-group";
import { SaveState } from "@patria/platform-kit/parts/save-state";
import { Section } from "@patria/platform-kit/parts/section";
import { Select } from "@patria/platform-kit/parts/select";
import { Stack } from "@patria/platform-kit/parts/stack";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { Textarea } from "@patria/platform-kit/parts/textarea";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { focusSoon } from "@/focus";
import { lettersLeft as left, limits, sessionLengths } from "@/limits";
import { FoundOffer } from "../../my-courses/found-offer";
import { LeaveGuard } from "../../my-courses/leave-guard";
import { useAskingAgain } from "../../my-courses/use-asking-again";
import { useSaving } from "../../my-courses/use-saving";
import { leaving, saveWords, signingOutLoses } from "../../my-courses/words";
import { missing, split, typed, type Fields } from "./words";

type Props = {
  memberId: string;
  /** What the server has, or a start for the first time. `revision` is 0 until they saved it once. */
  page: Fields;
  revision: number;
  suspended: boolean;
  /** The start is what they wrote when they asked to become a mentor. */
  fromApplication: boolean;
  /** Where everyone sees it. */
  path: string;
  zones: { value: string; label: string }[];
  topics: { id: number; name: string }[];
};

/** The fields that can be wrong, in the order they stand on the page. */
const checked = ["headline", "bio", "languages", "timeZone", "meetingUrl"] as const;
const idOf = (name: keyof Fields) => `mentor-${name}`;
/** Only a course's own pages are refused for that. */
const never = () => false;

/** A mentor's own page. Everyone can read what it says, so only the button saves it, as with a published course. */
export function MentorForm({ memberId, page, revision, suspended, fromApplication, path, zones, topics }: Props) {
  const router = useRouter();
  const [fields, setFields] = useState(page);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  // Two fields can change between two drawings: both were typed in before the page's script worked.
  const latest = useRef(fields);
  useLayoutEffect(() => {
    latest.current = fields;
  });
  const saving = useSaving<Fields>({ memberId, path: "/api/my-mentorship/profile", current: page, revision, itself: false, onSaved: () => router.refresh() });
  const { state, saver, found } = saving;
  useAskingAgain({ saver, state, found: found !== undefined, published: false, refusedAsPublished: never });

  // The page came again with something newer, saved somewhere else.
  useEffect(() => {
    if (saver.startFrom(revision)) setFields(page);
  }, [page, revision, saver]);
  // What an earlier visit left was saved after all: the page was gone before the answer came.
  useEffect(() => {
    if (found && JSON.stringify(found.value) === JSON.stringify(page)) saving.settled();
  }, [found, page]); // eslint-disable-line react-hooks/exhaustive-deps
  // The first time, the zone of this browser. Only the browser knows it, and it's no change of theirs to save or to lose.
  useEffect(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zones.some(({ value }) => value === here)) setFields((now) => (now.timeZone ? now : { ...now, timeZone: here }));
  }, [zones]);

  function set(part: Partial<Fields>) {
    const next = { ...latest.current, ...part };
    if (!saving.change(next)) return;
    setFields((latest.current = next));
    setDone(false);
  }
  function settle(kept?: Fields) {
    saving.settled();
    if (kept) set(kept);
    focusSoon(() => document.getElementById(idOf("headline")));
  }
  async function save() {
    setTried(true);
    const wrong = missing(latest.current);
    const first = checked.find((name) => wrong[name]);
    if (first) return focusSoon(() => document.getElementById(idOf(first)));
    // The first time, what stands here is to be saved also when nothing was changed.
    if (saver.revision === 0) set({});
    setBusy(true);
    const saved = await saving.saveAll();
    setBusy(false);
    setDone(saved);
  }

  const errors = tried ? missing(fields) : {};
  const problem = state.kind === "problem" ? state : undefined;
  const line = saveWords(state, "mentor-page", false, false);
  const visible = revision > 0 && !suspended;
  return (
    <Stack gap="lg">
      <PageHeader
        title="My mentor page"
        description="What students read about you before they ask for a session. Everyone can open it, also without an account."
        meta={visible && <TextLink alone href={path}>See what everyone sees</TextLink>}
      />
      {suspended && <Alert tone="danger" title="An admin suspended your page. Only you can see what is on it." />}
      {fromApplication && <Alert title="We filled in what you wrote when you asked to become a mentor. Nobody else sees it before you save." />}
      {found && <FoundOffer older={found.older} onUse={() => settle(found.value)} onThrowAway={() => settle()} />}
      <Hold when={found !== undefined}>
        <Form onSubmit={() => void save()}>
          <Section title="About you">
            <Field label="Who you are, in one line" id={idOf("headline")} help="Such as “Backend developer, 6 years with PostgreSQL”." error={errors.headline} count={left(limits.headline, fields.headline)}>
              <Input value={fields.headline} maxLength={limits.headline} onValueChange={(headline) => set({ headline })} autoComplete="off" />
            </Field>
            <Field label="More about you" id={idOf("bio")} help="What you do, and what a student can bring to you." error={errors.bio} count={left(limits.bio, fields.bio)}>
              <Textarea value={fields.bio} maxLength={limits.bio} rows={6} onValueChange={(bio) => set({ bio })} />
            </Field>
            {topics.length > 0 && (
              <Field label="Topics you can help with" id={idOf("topics")} help={`At most ${limits.topicsOfMentor}.`}>
                <CheckGroup options={topics.map(({ id, name }) => ({ value: String(id), label: name }))} value={fields.topics.map(String)} onValueChange={(picked) => set({ topics: picked.map(Number) })} most={limits.topicsOfMentor} />
              </Field>
            )}
            <Field label="Languages you speak in a session" id={idOf("languages")} help="With a comma between them, such as “Indonesian, English”." error={errors.languages}>
              <Input value={typed(fields.languages)} onValueChange={(languages) => set({ languages: split(languages) })} autoComplete="off" />
            </Field>
            <Field label="Your time zone" id={idOf("timeZone")} error={errors.timeZone}>
              <Select placeholder="Choose the city closest to you" options={zones} value={fields.timeZone || null} onValueChange={(timeZone) => set({ timeZone })} />
            </Field>
          </Section>
          <Section title="Your sessions">
            <Field label="New sessions">
              <RadioGroup
                options={[
                  { value: "open", label: "Open", hint: "Your page says that you take new sessions." },
                  { value: "closed", label: "Closed", hint: "Your page stays, and says that you take none now." },
                ]}
                value={fields.open ? "open" : "closed"}
                onValueChange={(value) => set({ open: value === "open" })}
              />
            </Field>
            <Field label="How long a session is">
              <Select options={sessionLengths.map((minutes) => ({ value: String(minutes), label: `${minutes} minutes` }))} value={String(fields.sessionMinutes)} onValueChange={(minutes) => set({ sessionMinutes: Number(minutes) as Fields["sessionMinutes"] })} />
            </Field>
            <Field label="Your usual link to the call, if you have one" id={idOf("meetingUrl")} help="Google Meet, Zoom or another. It isn't on your page: only a student whose session you confirm gets it." error={errors.meetingUrl}>
              <Input type="url" value={fields.meetingUrl} onValueChange={(meetingUrl) => set({ meetingUrl })} autoComplete="off" />
            </Field>
            <Field label="What a student should know before they ask" id={idOf("bookingNote")} help="Such as what to prepare. It isn't on your page: a student reads it while choosing a time." count={left(limits.bookingNote, fields.bookingNote)}>
              <Textarea value={fields.bookingNote} maxLength={limits.bookingNote} rows={3} onValueChange={(bookingNote) => set({ bookingNote })} />
            </Field>
          </Section>
          <FormBar notes={<DoneNote text={done ? (suspended ? "Saved. Nobody else sees it while your page is suspended." : "Saved. Everyone can read it now.") : undefined}>{visible && <TextLink alone href={path}>See what everyone sees</TextLink>}</DoneNote>}>
            <SaveState state={line.kind} byButton onRetry={state.kind === "retrying" || (problem && !problem.final) ? () => void save() : undefined}>
              {state.kind === "saved" && revision === 0 ? "Nobody sees this page until you save it." : line.text}
            </SaveState>
            {problem?.why === "signed-out" && (
              <ButtonLink href="/sign-in" newTab>
                Sign in in a new tab
              </ButtonLink>
            )}
            {problem?.why === "changed" && <Button onClick={() => window.location.reload()}>Reload</Button>}
            <Button type="submit" variant="primary" loading={busy} busyLabel="Saving" disabled={problem?.final}>
              Save
            </Button>
          </FormBar>
        </Form>
      </Hold>
      <LeaveGuard ask={() => saver.unsaved} description={leaving(false)} beforeSignOut={async () => (saver.unsaved || found ? { description: signingOutLoses(false), changes: true } : undefined)} />
    </Stack>
  );
}
