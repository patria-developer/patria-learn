import { cn } from "#lib/utils";

export type SkeletonProps = {
  shape?: "text" | "title" | "block" | "circle" | "course-card";
  /** How many to draw. */
  count?: number;
};

const bone = "animate-pulse rounded-md bg-muted";
const shapes = { text: "h-3.5 w-full last:w-3/5", title: "h-8 w-2/3", block: "h-32 w-full", circle: "size-[38px] rounded-full" };

/** The grey shape of what is coming. Nothing in words on screen. */
export function Skeleton({ shape = "text", count = 1 }: SkeletonProps) {
  const items = Array.from({ length: count }, (_, index) => index);
  if (shape === "course-card") {
    return (
      <>
        {items.map((index) => (
          <div key={index} aria-hidden="true" className="flex min-w-0 flex-col overflow-hidden rounded-leaf border bg-card">
            <div className="h-[132px] animate-pulse bg-muted" />
            <div className="flex flex-col gap-2.5 px-4 pt-3.5 pb-4">
              <div className={cn(bone, "h-5 w-2/5")} />
              <div className={cn(bone, "h-5 w-4/5")} />
              <div className={cn(bone, "h-3.5 w-full")} />
              <div className={cn(bone, "h-3.5 w-3/5")} />
            </div>
          </div>
        ))}
      </>
    );
  }
  return (
    <div aria-hidden="true" className="flex w-full min-w-0 flex-col gap-2.5">
      {items.map((index) => (
        <div key={index} className={cn(bone, shapes[shape])} />
      ))}
    </div>
  );
}
