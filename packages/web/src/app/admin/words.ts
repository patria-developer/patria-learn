/** Why an admin's change didn't happen, in words. */
import { limits } from "../../limits";
import type { Changed } from "../../change";

export type Why = Extract<Changed<object>, { ok: false }>["why"];
type Words = Partial<Record<Why, string>>;

const common: Words = {
  "signed-out": "You're signed out. Sign in again in a new tab, then try again.",
  "not-allowed": "Only admins can do this.",
  offline: "No answer from the site. Check your connection and try again.",
};
const failed = "That didn't work. Reload the page and try again.";

const say = (own: Words) => (why: Why) => own[why] ?? common[why] ?? failed;

export const unpublishRefused = say({
  changed: "That course isn't published any more.",
  gone: "That course isn't there any more.",
});

export const allowRefused = say({ gone: "That course isn't on this list any more." });

export const answerRefused = say({
  changed: "Someone else answered this application already.",
  gone: "That application isn't there any more.",
  invalid: `A note has at most ${limits.adminNote} letters.`,
});

export const roleRefused = say({ gone: "That member isn't there any more." });

export const topicRefused = say({
  gone: "That topic isn't there any more.",
  "no-name": "Give the topic a name.",
  "too-long": `A topic's name has at most ${limits.topic} letters.`,
  taken: "There is a topic with that name already.",
  "last-one": "This is the only topic that is shown. Show or add another one first, or nobody could write a course.",
});
