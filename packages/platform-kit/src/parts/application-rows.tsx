import type { ReactNode } from "react";
import { ApplicationText, type ApplicationTextProps } from "#parts/application-text";

export type ApplicationRow = ApplicationTextProps & {
  id: number;
  /** Who asks. */
  name: string;
  /** Such as "Asked 3 days ago". */
  when: string;
  /** The answers, as small buttons. */
  actions: ReactNode;
};

/** Who asks to become a mentor, each with everything they wrote: it's what the answer goes by. */
export function ApplicationRows({ label, rows }: { label: string; rows: ApplicationRow[] }) {
  return (
    <ul aria-label={label} className="min-w-0 divide-y border-y">
      {rows.map(({ id, name, when, actions, ...written }) => (
        <li key={id} className="flex min-w-0 flex-col gap-4 py-5">
          <div className="min-w-0">
            <h3 dir="auto" className="text-card-title wrap-anywhere">
              {name}
            </h3>
            <p className="text-meta text-muted-foreground">{when}</p>
          </div>
          <ApplicationText {...written} />
          <div role="group" aria-label={name} className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        </li>
      ))}
    </ul>
  );
}
