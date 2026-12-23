export const coverKinds = ["indigo", "sky", "soft", "close"] as const;

export type CoverKind = (typeof coverKinds)[number];
