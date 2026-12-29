/**
 * What the writing pages, the note under a lesson and a mentor's page say about saving and about a "no". One home, so each sentence is true wherever it shows.
 * "Saved" only comes from a state that means the server said so.
 */
import type { SaveStateProps } from "@patria/platform-kit/parts/save-state";
import { limits } from "../../limits";
import type { SaveState } from "@/saving";
import type { Reason } from "@/server/api";

/** Why the server said no, or that no answer came. Reasons these pages can't get fall to the general sentence. */
type Why = Reason | "offline" | "blocked";
export type What = "course" | "lesson" | "note" | "mentor-page";

const signedOut = "You're signed out. Sign in again in a new tab, then come back here.";
const notMentor = "You aren't a mentor any more, so nothing can be saved here.";
const otherSite = "Not saved. This page was opened at another address than the site's own, so nothing can be changed from it.";

export const takenOff = "An admin took this course off. You can change it, and publish it again after an admin allows it.";

/** Asked before a link leads away from changes that won't save by themselves. */
export const leaving = (published: boolean) =>
  published
    ? "Your changes aren't saved. Readers still see the saved version. This tab keeps your changes, and asks about them when you come back to this page."
    : "Your changes aren't saved. This tab keeps them, and asks about them when you come back to this page.";
/** Asked before signing out, which clears what the tab keeps. */
export const signingOutLoses = (published: boolean) =>
  published ? "Your changes aren't saved. Readers still see the saved version. Signing out throws your changes away." : "Your changes aren't saved. Signing out throws them away.";

export const notAdded = "A title you typed isn't added yet.";

/** Why a save was refused. */
function refused(why: Why, what: What): string {
  switch (why) {
    case "signed-out":
      return signedOut;
    case "not-allowed":
      return `Not saved. ${notMentor} Copy what you still need.`;
    case "gone":
      if (what === "note") return "Not saved. This lesson isn't published any more. Copy what you still need.";
      // The server can't say which it is, and each half is true for one of them.
      return what === "course"
        ? "This course isn't there any more, or you're signed in as someone else."
        : "This lesson was deleted, or you're signed in as someone else. Copy what you still need.";
    case "changed":
      return "This was changed somewhere else, maybe in another tab. Copy what you still need, then reload.";
    case "invalid":
      if (what === "note") break;
      if (what === "mentor-page") return "Not saved. Check the fields, and pick topics from the list. Maybe an admin changed it: reload the page to see.";
      return what === "course"
        ? "Not saved. Check that the course, every chapter and every lesson has a title, and pick a topic from the list."
        : "Not saved. A lesson needs a title, and text this editor can save.";
    case "too-long":
      if (what === "note") return `Not saved. A note has room for ${limits.note.toLocaleString("en")} letters. Make it shorter.`;
      return "This lesson is too long to save. Make it shorter, or split it into two lessons.";
    case "nothing-to-read":
      return what === "course"
        ? "Not saved. A published course needs a description and at least one lesson with something in it. Unpublish it first."
        : "Not saved. A published course needs at least one lesson with something in it. Unpublish it first.";
    case "other-site":
      return otherSite;
    case "blocked":
      return "Not saved. Something between you and the site refused it, maybe because of what the text says. Copy your text, then change it a little and try again.";
  }
  return "Not saved. Something went wrong. Try again.";
}

/** The line next to the buttons. `surprise`: the course was published from somewhere else while this page was open. */
export function saveWords(state: SaveState, what: What, published: boolean, surprise: boolean): { kind: SaveStateProps["state"]; text: string } {
  switch (state.kind) {
    case "saved":
      return { kind: "saved", text: "Saved" };
    case "saving":
      return { kind: "saving", text: "Saving…" };
    case "retrying":
      return { kind: "problem", text: "Not saved yet. Trying again…" };
    case "unsaved":
      if (surprise) return { kind: "unsaved", text: "This course is published now. Press Save changes to show this to readers." };
      return { kind: "unsaved", text: published ? "Changes not saved. Press Save changes to show them to readers." : "Not saved yet" };
    case "problem":
      return { kind: "problem", text: refused(state.why, what) };
  }
}

const unanswered = "The site didn't answer, so we can't tell whether it worked. Reload the page to see.";

/** A button that changes something right away, and was told no. */
function no(why: Why, start: string): string {
  switch (why) {
    case "offline":
      return unanswered;
    case "signed-out":
      return `${start} ${signedOut}`;
    case "not-allowed":
      return `${start} ${notMentor}`;
    case "gone":
      return `${start} This course isn't there any more, or you're signed in as someone else.`;
    case "taken-off":
      return takenOff;
    case "blocked":
      return `${start} Something between you and the site refused it, maybe because of what the text says. Change it a little and try again.`;
    case "other-site":
      return `${start} This page was opened at another address than the site's own.`;
    default:
      return `${start} Something went wrong. Try again.`;
  }
}

/** What a course needs before readers get it, as the end of a sentence. */
export function stillNeeds({ description, topic, lesson }: { description: boolean; topic?: boolean; lesson: boolean }) {
  const all = [description && "a short description", topic && "a topic", lesson && "at least one lesson with something in it"].filter((each): each is string => Boolean(each));
  return all.length > 2 ? `${all.slice(0, -1).join(", ")}, and ${all.at(-1)}` : all.join(", and ");
}

/** The same as lines of their own, when Publish or Save changes is pressed too soon. */
export const beforeReaders = {
  title: "Give the course a title.",
  description: "Add a short description. Readers see it in the catalog.",
  topic: "Choose a topic.",
  lesson: "Write at least one lesson. Empty lessons are not shown to readers.",
};
/** `needed` is what the page sees missing. It sees nothing when another tab took something away meanwhile. */
export function publishNo(why: Why, needed: string) {
  if (why !== "nothing-to-read") return no(why, "Not published.");
  return needed ? `Not published. The course still needs ${needed}.` : "Not published. A course needs a description and at least one lesson with something in it.";
}
export const unpublishNo = (why: Why) => no(why, "Not unpublished.");
/** A cover that didn't get saved. It is still picked on the page, so the button can be pressed again. */
export function coverNo(why: Why) {
  if (why === "changed") return "Not saved: the course was changed somewhere else, maybe in another tab. Press the button again to save this cover.";
  if (why === "invalid") return "Not saved. The picture isn't there any more. Upload it again.";
  return no(why, "Not saved.");
}
export const deleteNo = (why: Why) => no(why, "Not deleted.");

export const tooMany = `You have ${limits.coursesPerMember} courses, which is the most one member can have. Delete one to make another.`;

export function createNo(why: Why) {
  if (why === "too-many") return tooMany;
  if (why === "offline") return "The site didn't answer. The course may have been made: look in My courses before you try again.";
  if (why === "invalid") return "Not created. Check the fields, then try again.";
  return no(why, "Not created.");
}

export const needs = {
  title: "Give it a title.",
};

/** Said once on My courses, after a course was deleted on its own page. */
export const saidKey = "patria:said";
