import type { ReactNode } from "react";
import { cn } from "#lib/utils";
import { Badge } from "#parts/badge";

export type TopicRow = {
  id: number;
  name: string;
  hidden: boolean;
  /** Such as "3 published courses". */
  meta: string;
  actions: ReactNode;
  /** Takes the row's place, such as the field for a new name. */
  editing?: ReactNode;
};

/** Topics as lines: a name, how many courses it has, and what can be done with it. */
export function TopicRows({ label, rows }: { label: string; rows: TopicRow[] }) {
  return (
    <ul aria-label={label} className="min-w-0 divide-y border-y">
      {rows.map((row) => (
        <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5">
          {row.editing ?? (
            <>
              <div className="min-w-0 flex-[1_1_9rem]">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className={cn("min-w-0 text-read leading-snug font-semibold tracking-normal wrap-anywhere", row.hidden && "text-muted-foreground")}>{row.name}</h3>
                  {row.hidden && <Badge tone="muted">Hidden</Badge>}
                </div>
                <p className="text-meta text-muted-foreground">{row.meta}</p>
              </div>
              <div role="group" aria-label={row.name} className="flex flex-wrap items-center gap-2">
                {row.actions}
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
