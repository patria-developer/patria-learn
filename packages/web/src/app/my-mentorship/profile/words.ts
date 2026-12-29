/** The fields of a mentor's page, and what still has to change in them. The server checks the same again. */
import { limits, type sessionLengths } from "../../../limits";
import { cleanLine, cleanText } from "../../../text";
import { webAddress } from "../../../web-address";

export type Fields = {
  headline: string;
  bio: string;
  /** As they are typed between commas, so also with spaces, or empty. */
  languages: string[];
  topics: number[];
  timeZone: string;
  sessionMinutes: (typeof sessionLengths)[number];
  meetingUrl: string;
  bookingNote: string;
  open: boolean;
};

/** Languages as someone types them, and back. Nothing is cleaned here, or a space could never be typed. */
export const typed = (languages: string[]) => languages.join(",");
export const split = (text: string) => text.split(",");

export function missing({ headline, bio, languages, timeZone, meetingUrl }: Fields): Partial<Record<keyof Fields, string>> {
  const named = languages.map(cleanLine).filter(Boolean);
  const link = webAddress(meetingUrl);
  return {
    ...(!cleanLine(headline) && { headline: "Say who you are in one line." }),
    ...(!cleanText(bio) && { bio: "Write something about yourself." }),
    ...(!named.length && { languages: "Name at least one language." }),
    ...(new Set(named.map((name) => name.toLowerCase())).size > limits.languages && { languages: `Name at most ${limits.languages}, with a comma between them.` }),
    ...(named.some((name) => name.length > limits.language) && { languages: `Put a comma between the languages. Each has at most ${limits.language} letters.` }),
    ...(!timeZone && { timeZone: "Choose your time zone." }),
    ...(cleanLine(meetingUrl) && !link && { meetingUrl: "This isn't a link. Copy it from your browser's address bar, or leave the field empty." }),
    ...(link && link.length > limits.link && { meetingUrl: `This link is too long. It has at most ${limits.link} letters.` }),
  };
}
