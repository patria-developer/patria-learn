/**
 * The pictures a link preview shows, one for each cover, with their alt words. `bun scripts/preview-pictures.ts` makes
 * them from the kit's SharePicture. They are imported, so a new picture gets a new address and apps fetch it again.
 */
import type { CoverKind } from "@patria/platform-kit/parts/course-cover";
import close from "./close.png";
import indigo from "./indigo.png";
import sky from "./sky.png";
import soft from "./soft.png";

export const previewSize = { width: 1200, height: 630 };

export const previewPictures: Record<CoverKind, { file: typeof indigo; alt: string }> = {
  indigo: { file: indigo, alt: "The Patria Learn logo under two leaf shapes on indigo" },
  sky: { file: sky, alt: "The Patria Learn logo under two leaf shapes on sky blue" },
  soft: { file: soft, alt: "The Patria Learn logo under two leaf shapes on a pale background" },
  close: { file: close, alt: "The Patria Learn logo under a close-up of two leaf shapes on indigo" },
};
