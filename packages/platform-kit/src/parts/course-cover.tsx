import type { CoverKind } from "#lib/covers";
import { cn } from "#lib/utils";

export { coverKinds, type CoverKind } from "#lib/covers";

/** An author's own picture: which part of it shows (0 to 100) and how much it is enlarged (1 to 3). */
export type CoverPicture = { src: string; across: number; down: number; zoom: number };

export type CourseCoverProps = {
  kind?: CoverKind;
  /** Fills the cover in place of the shapes. */
  picture?: CoverPicture | null;
  /** The course's number: two covers of one color then differ. */
  seed?: number;
  /** For a card that can be a row (under data-view="list"): there the cover is a small square, with this letter. */
  letter?: string;
  /** Lets the cover move to its place on the next page. Only one element of a page can have a name. */
  transitionName?: string;
};

/* The logo's leaf on a ground, in four color pairs: the ground, the leaf, the letter of a row and the lesson count. */
const pairs: Record<CoverKind, { back: string; leaf: string; letter: string; count: string; right: boolean }> = {
  indigo: { back: "bg-brand", leaf: "bg-brand-sky", letter: "text-brand-white", count: "bg-brand-white text-brand-ink", right: false },
  sky: { back: "bg-brand-sky", leaf: "bg-brand", letter: "text-brand-ink", count: "bg-brand-white text-brand-ink", right: true },
  soft: { back: "bg-secondary", leaf: "bg-brand", letter: "text-secondary-foreground", count: "bg-brand-sky text-brand-ink", right: false },
  close: { back: "bg-brand", leaf: "bg-brand-white", letter: "text-brand-white", count: "bg-brand-sky text-brand-ink", right: true },
};

/** Three leaf widths, for a leaf that starts at the left and for one that ends at the right. */
const leaves = {
  left: ["left-5 right-12", "left-5 right-[38%]", "left-5 right-5"],
  right: ["left-12 right-5", "left-[38%] right-5", "left-5 right-5"],
};
const counts = { left: ["left-5", "left-5", "left-5"], right: ["left-12", "left-[38%]", "left-5"] };

/** Decoration only. Fills the width it is given. */
export function CourseCover({ kind = "indigo", picture, seed = 0, letter, transitionName }: CourseCoverProps) {
  const pair = pairs[kind];
  const row = letter !== undefined;
  return (
    <div
      aria-hidden="true"
      style={transitionName ? { viewTransitionName: transitionName } : undefined}
      className={cn(
        "relative h-[9.5rem] w-full shrink-0 overflow-hidden",
        picture ? "bg-secondary outline-1 -outline-offset-1 outline-border" : pair.back,
        row && "in-data-[view=list]:size-11 in-data-[view=list]:rounded-leaf",
      )}
    >
      {picture ? (
        <img
          src={picture.src}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          style={{ objectPosition: `${picture.across}% ${picture.down}%`, transform: `scale(${picture.zoom})`, transformOrigin: `${picture.across}% ${picture.down}%` }}
        />
      ) : (
        <>
          <span
            className={cn(
              "absolute top-4 h-24 origin-bottom-left rounded-leaf-cover transition-transform duration-200 motion-safe:group-hover/course:-rotate-[1.5deg]",
              pair.leaf,
              leaves[pair.right ? "right" : "left"][seed % 3],
              row && "in-data-[view=list]:hidden",
            )}
          />
          {row && <span className={cn("hidden size-full place-items-center text-card-title leading-none font-extrabold in-data-[view=list]:grid", pair.letter)}>{letter}</span>}
        </>
      )}
    </div>
  );
}

export type LessonCountProps = Pick<CourseCoverProps, "kind" | "picture" | "seed"> & { count: number };

/** "5 lessons" on a cover. The box around the cover places it: it is a sibling of the cover, so a row can move it. */
export function LessonCount({ count, kind = "indigo", picture, seed = 0 }: LessonCountProps) {
  const pair = pairs[kind];
  return (
    <span
      className={cn(
        "absolute rounded-[4px_10px_10px_10px] px-2.5 py-[3px] text-meta font-semibold whitespace-nowrap",
        "transition-transform duration-200 motion-safe:group-hover/course:-translate-y-[3px]",
        picture ? "top-[7.1rem] left-3 bg-brand-white text-brand-ink" : cn("top-[7.375rem]", pair.count, counts[pair.right ? "right" : "left"][seed % 3]),
        // In a row it is one of the words.
        "in-data-[view=list]:static in-data-[view=list]:bg-transparent in-data-[view=list]:p-0 in-data-[view=list]:font-normal in-data-[view=list]:text-muted-foreground in-data-[view=list]:translate-y-0!",
      )}
    >
      {count === 1 ? "1 lesson" : `${count} lessons`}
    </span>
  );
}
