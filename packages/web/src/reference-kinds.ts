/** What a card in a lesson can lead to. The browser, the server and the page that shows lessons all read this list. */
export const referenceKinds = ["article", "docs", "repo", "video", "slides", "tool"] as const;

export type ReferenceKind = (typeof referenceKinds)[number];

export const isReferenceKind = (value: unknown): value is ReferenceKind => (referenceKinds as readonly unknown[]).includes(value);
