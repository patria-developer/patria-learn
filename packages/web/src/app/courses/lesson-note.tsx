"use client";

import { Answer } from "@patria/platform-kit/parts/answer";
import { Button, ButtonLink } from "@patria/platform-kit/parts/button";
import { Field } from "@patria/platform-kit/parts/field";
import { Hold } from "@patria/platform-kit/parts/hold";
import { LessonTools } from "@patria/platform-kit/parts/lesson-tools";
import { Row } from "@patria/platform-kit/parts/row";
import { SaveState } from "@patria/platform-kit/parts/save-state";
import { Stack } from "@patria/platform-kit/parts/stack";
import { TextLink } from "@patria/platform-kit/parts/text-link";
import { Textarea } from "@patria/platform-kit/parts/textarea";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { focusSoon } from "@/focus";
import { lettersLeft, limits } from "@/limits";
import { FoundOffer } from "../my-courses/found-offer";
import { LeaveGuard } from "../my-courses/leave-guard";
import { useAskingAgain } from "../my-courses/use-asking-again";
import { useSaving } from "../my-courses/use-saving";
import { leaving, saveWords, signingOutLoses } from "../my-courses/words";
import { useMark } from "./use-mark";

type Note = { text: string };
type Props = {
  memberId: string;
  lesson: number;
  note: Note & { revision: number; bookmarked: boolean };
  finished: boolean;
};

const box = "my-note";

/**
 * Under a lesson: a note only this member sees, a bookmark, and the button to mark it as finished. A visitor doesn't get
 * this. Without a note there is only a button for it, so the page stays calm. A note saves the way a draft does.
 */
export function LessonNote({ memberId, lesson, note, finished }: Props) {
  const router = useRouter();
  const bookmark = useMark(lesson, "bookmarked", note.bookmarked);
  const finish = useMark(lesson, "finished", finished);
  const [text, setText] = useState(note.text);
  const [opened, setOpened] = useState(note.text !== "");
  const [touched, setTouched] = useState(false);
  const saving = useSaving<Note>({
    memberId,
    path: `/api/my-learning/lessons/${lesson}/note`,
    current: { text: note.text },
    revision: note.revision,
    itself: true,
    // The first one: a copy of this page that the browser kept for Back still says there is none.
    onSaved: () => saver.revision === 1 && !saver.unsaved && router.refresh(),
  });
  const { state, saver, found } = saving;
  const open = opened || found !== undefined;

  // The page came again with a newer note, written somewhere else.
  useEffect(() => {
    if (!saver.startFrom(note.revision)) return;
    setText(note.text);
    if (note.text) setOpened(true);
  }, [note.revision, note.text, saver]);
  // What an earlier visit left was saved after all: the page was gone before the answer came.
  useEffect(() => {
    if (found?.value.text === note.text) saving.settled();
  }, [found?.value.text, note.text]); // eslint-disable-line react-hooks/exhaustive-deps

  const toNote = () => focusSoon(() => document.getElementById(box));
  function write(value: string) {
    if (!saving.change({ text: value })) return;
    setText(value);
    setTouched(true);
  }
  function use(kept?: Note) {
    saving.settled();
    setOpened(true);
    if (kept) write(kept.text);
    toNote();
  }
  async function beforeSignOut() {
    if (saver.unsaved && state.kind !== "problem") await saving.saveAll("itself");
    if (saver.unsaved || found) return { description: signingOutLoses(false), changes: true };
  }

  const problem = state.kind === "problem" ? state : undefined;
  const line = saveWords(state, "note", false, false);
  return (
    <LessonTools>
      {open && (
        <>
          <AskAgain saver={saver} state={state} found={found !== undefined} />
          {found && <FoundOffer older={found.older} onUse={() => use(found.value)} onThrowAway={() => use()} />}
          <Hold when={found !== undefined}>
            <Stack gap="xs">
              <Field label="My note" id={box} help="Only you see it." count={lettersLeft(limits.note, text)}>
                <Textarea value={text} rows={5} maxLength={limits.note} onValueChange={write} />
              </Field>
              <Row>
                {/* There from the start, so nothing moves with the first letter. */}
                <SaveState state={line.kind} onRetry={state.kind === "retrying" || (problem && !problem.final) ? () => void saver.saveNow() : undefined}>
                  {touched ? line.text : "It saves by itself."}
                </SaveState>
                {problem?.why === "signed-out" && (
                  <ButtonLink size="sm" href="/sign-in" newTab>
                    Sign in in a new tab
                  </ButtonLink>
                )}
                {problem?.why === "changed" && (
                  <Button size="sm" onClick={() => window.location.reload()}>
                    Reload
                  </Button>
                )}
                <TextLink href="/my-learning/notes">All my notes</TextLink>
              </Row>
            </Stack>
          </Hold>
        </>
      )}
      <Row>
        {!open && (
          <Button
            onClick={() => {
              setOpened(true);
              toNote();
            }}
          >
            Write a note
          </Button>
        )}
        <Button {...bookmark.button}>{bookmark.on ? "Remove bookmark" : "Bookmark"}</Button>
        <Button {...finish.button} icon={finish.on ? undefined : "check"}>
          {finish.on ? "Mark as not finished" : "Mark as finished"}
        </Button>
        <Answer bad={bookmark.problem !== undefined}>
          {bookmark.problem ??
            (bookmark.on && (
              <>
                Bookmarked. <TextLink href="/my-learning/notes">See My notes</TextLink>
              </>
            ))}
        </Answer>
        <Answer bad={finish.problem !== undefined}>
          {finish.problem ??
            (finish.on && (
              <>
                Finished. <TextLink href="/my-learning">See My learning</TextLink>
              </>
            ))}
        </Answer>
      </Row>
      <LeaveGuard ask={() => saver.unsaved && problem !== undefined} description={leaving(false)} beforeSignOut={beforeSignOut} />
    </LessonTools>
  );
}

/** Asks for the note again, once it's on the screen: Back shows an old copy, and another tab can change it. */
function AskAgain(props: Pick<Parameters<typeof useAskingAgain<Note, object>>[0], "saver" | "state" | "found">) {
  useAskingAgain({ ...props, published: false, refusedAsPublished: never });
  return null;
}
/** Only a course's own pages are refused for that. */
const never = () => false;
