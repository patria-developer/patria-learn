/** Whether there is anything to see: not only spaces, or characters that show nothing, such as a zero-width space. */
export const canBeSeen = (text: string) => /[^\s\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/u.test(text);

/** A line of text as we store and search it: no odd spaces, nothing Postgres refuses, and empty when there is nothing to see. */
export const cleanLine = (text: string) => (canBeSeen(text) ? clean(text).replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim() : "");

/** Text of more than one line, as we store it: at most one empty line in a row, no spaces at an end, and empty when there is nothing to see. */
export const cleanText = (text: string) => (canBeSeen(text) ? clean(text).replace(/\r\n?/g, "\n").split("\n").map(cleanLine).join("\n").replace(/\n{3,}/g, "\n\n").trim() : "");

/** Postgres refuses the character NUL and half an emoji. A paste can bring in both. */
export const clean = (text: string) => text.normalize("NFC").replace(/\0/g, "").replace(/\p{Cs}/gu, "");

/** Longer searches are cut here. The search box then shows what was searched. */
const longestSearch = 100;
/** What was asked for, in the form it is searched: no odd spaces, no characters Postgres refuses, no emoji cut in half. */
export const cleanSearch = (words: string) => cleanLine(cleanLine(words).slice(0, longestSearch));
