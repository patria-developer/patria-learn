import { coverKinds } from "@patria/platform-kit/parts/course-cover";

/** A course's cover is stored as plain text. A name the kit doesn't know gives none, and CourseCover then shows its first. */
export const coverKind = (name: string) => coverKinds.find((kind) => kind === name);
