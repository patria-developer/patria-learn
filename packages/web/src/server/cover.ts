/**
 * A course's own cover picture, as a field any query on `courses` can select. Without a picture a course shows one of the
 * default covers, which `courses.cover` names.
 */
import { sql } from "drizzle-orm";
import { courses, images } from "./db/schema";

export type CoverPicture = {
  id: string;
  /** Where the picture is. It answers 404 to anyone who may not see it. */
  src: string;
  width: number;
  height: number;
  /** Which part shows, 0 to 100. */
  across: number;
  down: number;
  /** 1 to 3. */
  zoom: number;
};

/** The limits of the placing. A number outside them is brought to the nearest one. */
export const placing = { across: [0, 100], down: [0, 100], zoom: [1, 3] } as const;

// The query is nested so its columns keep their tables' names. A query on one table alone would drop them otherwise.
export const coverPicture = sql<CoverPicture | null>`${sql`(
  select json_build_object('id', ${images.id}, 'src', '/images/' || ${images.id}, 'width', ${images.width}, 'height', ${images.height},
    'across', ${courses.coverAcross}, 'down', ${courses.coverDown}, 'zoom', ${courses.coverZoom})
  from ${images} where ${images.id} = ${courses.coverImage}
)`}`;
