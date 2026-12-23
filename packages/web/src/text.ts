/** Whether there is anything to see: not only spaces, or characters that show nothing, such as a zero-width space. */
export const canBeSeen = (text: string) => /[^\s\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/u.test(text);

/** A line of text as we store and search it: no odd spaces, nothing Postgres refuses, and empty when there is nothing to see. */
export const cleanLine = (text: string) => (canBeSeen(text) ? clean(text).replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim() : "");

/** Postgres refuses the character NUL and half an emoji. A paste can bring in both. */
export const clean = (text: string) => text.normalize("NFC").replace(/\0/g, "").replace(/\p{Cs}/gu, "");
