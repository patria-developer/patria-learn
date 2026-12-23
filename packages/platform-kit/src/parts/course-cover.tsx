import type { CoverKind } from "#lib/covers";
import { cn } from "#lib/utils";

export { coverKinds, type CoverKind } from "#lib/covers";

export type CourseCoverProps = { kind?: CoverKind };

/* The two logo shapes: a background, the big leaf, the small one, and where they sit. */
const covers: Record<CoverKind, { back: string; big: string; small: string; place: string }> = {
  indigo: { back: "bg-brand", big: "bg-brand-sky", small: "bg-brand-white", place: "top-[14px] right-[26px]" },
  sky: { back: "bg-brand-sky", big: "bg-brand", small: "bg-brand-white", place: "top-[14px] left-[26px] -scale-x-100" },
  soft: { back: "bg-muted", big: "bg-brand", small: "bg-brand-sky", place: "top-5 right-1/2 -mr-[42px]" },
  close: { back: "bg-brand", big: "bg-brand-white", small: "bg-brand-sky", place: "-top-[26px] -right-2.5 origin-top-right scale-[1.7]" },
};

/** Decoration only. Fills the width it is given. */
export function CourseCover({ kind = "indigo" }: CourseCoverProps) {
  const cover = covers[kind];
  return (
    <div aria-hidden="true" className={cn("relative h-[132px] w-full shrink-0 overflow-hidden", cover.back)}>
      <div className={cn("absolute h-[136px] w-[102px]", cover.place)}>
        <span className={cn("absolute top-0 left-0 size-[84px] rounded-[31px_16px_30px_0]", cover.big)} />
        <span className={cn("absolute top-[92px] left-0 size-[42px] rounded-[15px_0_14px_14px]", cover.small)} />
      </div>
    </div>
  );
}
