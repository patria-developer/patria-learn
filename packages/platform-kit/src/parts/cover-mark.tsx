import { placedStyle, type PlacedPicture } from "#lib/cover-placing";
import type { CoverKind } from "#lib/covers";
import { cn } from "#lib/utils";

export type CoverMarkProps = {
  /** The first letter is shown when the course has no picture. */
  title: string;
  cover?: CoverKind;
  picture?: PlacedPicture;
};

const marks: Record<CoverKind, string> = {
  indigo: "bg-brand text-brand-white",
  sky: "bg-brand-sky text-brand-ink",
  soft: "bg-secondary text-secondary-foreground",
  close: "bg-brand text-brand-white",
};

/** The small cover of a course in a row. Decoration only: the title stands beside it. */
export function CoverMark({ title, cover = "indigo", picture }: CoverMarkProps) {
  return (
    <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center overflow-hidden rounded-leaf text-card-title leading-none font-extrabold", picture ? "bg-secondary" : marks[cover])}>
      {picture ? <img src={picture.src} alt="" loading="lazy" decoding="async" className="size-full object-cover" style={placedStyle(picture)} /> : [...title.trim()][0]}
    </span>
  );
}
