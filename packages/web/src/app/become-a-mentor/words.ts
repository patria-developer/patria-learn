/** What the page to become a mentor says about a field, and about a "no". */
import type { Changed } from "../../change";
import { limits } from "../../limits";
import { cleanLine, cleanText } from "../../text";
import { webAddress } from "../../web-address";

export type Fields = { headline: string; bio: string; expertise: string; portfolioUrl: string };
export const empty: Fields = { headline: "", bio: "", expertise: "", portfolioUrl: "" };

/** What still has to change, for each field. The server checks the same again. */
export function missing({ headline, bio, expertise, portfolioUrl }: Fields): Partial<Fields> {
  const link = webAddress(portfolioUrl);
  return {
    ...(!cleanLine(headline) && { headline: "Say who you are in one line." }),
    ...(!cleanText(bio) && { bio: "Write something about yourself." }),
    ...(!cleanLine(expertise) && { expertise: "Name at least one thing you can teach." }),
    ...(cleanLine(portfolioUrl) && !link && { portfolioUrl: "This isn't a link. Copy it from your browser's address bar, or leave the field empty." }),
    ...(link && link.length > limits.link && { portfolioUrl: `This link is too long. It has at most ${limits.link} letters.` }),
  };
}

export type Why = Extract<Changed<object>, { ok: false }>["why"];

/** Why the application wasn't sent. What was typed is still there. */
export function applyNo(why: Why) {
  switch (why) {
    case "offline":
      return "The site didn't answer. Check your connection, then press the button again. The same application is never sent twice.";
    case "signed-out":
      return "Not sent. You're signed out. Sign in again in a new tab, then come back here.";
    case "not-allowed":
      return "Not sent. Only a student can ask, and that has changed for you. Reload the page.";
    case "pending":
      return "Not sent. Another application of yours is waiting already, maybe from another tab. Reload the page to see it.";
    case "invalid":
      return "Not sent. Check the fields, then try again.";
    case "other-site":
      return "Not sent. This page was opened at another address than the site's own.";
    case "blocked":
      return "Not sent. Something between you and the site refused it, maybe because of what the text says. Change it a little and try again.";
    default:
      return "Not sent. Something went wrong. Try again.";
  }
}
