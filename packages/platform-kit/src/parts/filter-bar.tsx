import type { ReactNode } from "react";

export type FilterBarProps = {
  /** A QuickFilter. */
  topics: ReactNode;
  /** PickMenus and a ViewSwitch. */
  picks: ReactNode;
};

/**
 * The topics as words, then how to narrow, order and show. It stays at the top while the list scrolls. It reaches the
 * edges of a `Page` of the width "full". When there is no room beside the topics, the picks go to a second line.
 */
export function FilterBar({ topics, picks }: FilterBarProps) {
  return (
    <div className="sticky top-0 z-20 -mx-[clamp(1rem,2.5vw,3rem)] flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 border-b bg-background px-[clamp(1rem,2.5vw,3rem)] py-2 print:static">
      <div className="max-w-full min-w-0 flex-none max-sm:w-full">{topics}</div>
      <div className="ml-auto flex min-w-0 items-center gap-3 max-sm:ml-0 max-sm:w-full">{picks}</div>
    </div>
  );
}
