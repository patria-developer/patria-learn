import { cn } from "#lib/utils";

export type StateMarkProps = {
  /** The leaf's classes: filled with a color, or only an edge. */
  mark: string;
  /** For a state somebody has to notice. */
  bad?: boolean;
  children: string;
};

/** A small leaf and the word for a state, so color never says it alone. */
export function StateMark({ mark, bad, children }: StateMarkProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-meta font-semibold", bad ? "text-destructive" : "text-foreground")}>
      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-[4px_4px_4px_1px]", mark)} />
      {children}
    </span>
  );
}
