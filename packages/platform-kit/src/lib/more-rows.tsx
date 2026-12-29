import { useEffect, useRef } from "react";
import Link from "#lib/link";

/** Under a list: how many are shown, and a link that shows more. */
export type More = { shown: string; next?: { href: string; label: string } };

/** For a list with a `More`. The cursor goes to the first row that was added, so a keyboard goes on from there. */
export function useMoreRows(count: number) {
  const list = useRef<HTMLUListElement>(null);
  /** The number of rows when "Show more" was pressed. */
  const from = useRef<number>(undefined);
  useEffect(() => {
    if (from.current === undefined || count <= from.current) return;
    const added = list.current?.children[from.current];
    from.current = undefined;
    added?.querySelector<HTMLElement>("a, button")?.focus();
  }, [count]);
  return { list, asked: () => void (from.current = count) };
}

export const MoreRows = ({ more, onAsk }: { more: More; onAsk: () => void }) => (
  <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
    {more.next && (
      <Link href={more.next.href} scroll={false} onClick={onAsk} className="inline-flex min-h-9 items-center rounded-lg border border-outline px-4 text-ui font-semibold hover:bg-muted pointer-coarse:min-h-11">
        {more.next.label}
      </Link>
    )}
    <span className="text-meta text-muted-foreground">{more.shown}</span>
  </p>
);
