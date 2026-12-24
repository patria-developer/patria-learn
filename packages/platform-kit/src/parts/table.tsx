import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type TableColumn = { key: string; label: string; align?: "start" | "end"; hideLabel?: boolean };
export type TableRow = { id: string; cells: Record<string, ReactNode> };

export type TableProps = {
  /** What the table lists. Read out by screen readers. */
  caption: string;
  columns: TableColumn[];
  rows: TableRow[];
  /** Shown in place of the rows when there are none. */
  empty?: string;
};

export function Table({ caption, columns, rows, empty = "Nothing here yet." }: TableProps) {
  return (
    // Focusable so a keyboard can scroll a table that is wider than the screen.
    <div role="group" aria-label={caption} tabIndex={0} className="relative w-full overflow-x-auto rounded-lg">
      <table className="w-full border-collapse text-[0.90625rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={cn("border-b px-3 py-2.5 text-left font-semibold whitespace-nowrap text-muted-foreground", column.align === "end" && "text-right")}>
                <span className={cn(column.hideLabel && "sr-only")}>{column.label}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b last:border-b-0 hover:bg-muted">
              {columns.map((column) => (
                <td key={column.key} className={cn("px-3 py-2.5 align-middle", column.align === "end" && "text-right")}>
                  {row.cells[column.key]}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-muted-foreground">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
