/** The five things the / menu offers, the same words in both editors. */
export const ITEMS = [
  { id: "heading", title: "Heading", hint: "Start a new part", words: ["title", "h2"], icon: "H" },
  { id: "code", title: "Code", hint: "A block of code", words: ["snippet", "pre"], icon: "</>" },
  { id: "image", title: "Image", hint: "From a web address", words: ["picture", "photo"], icon: "▣" },
  { id: "youtube", title: "YouTube video", hint: "From a pasted link", words: ["video", "yt"], icon: "▶" },
  { id: "callout", title: "Callout", hint: "A note that stands out", words: ["note", "tip", "box"], icon: "!" },
] as const;

export type ItemId = (typeof ITEMS)[number]["id"];
