"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Choice } from "#lib/choice";
import Link from "#lib/link";
import { cn } from "#lib/utils";

export type PickMenuProps = {
  /** What is being chosen, such as "Level". */
  label: string;
  /** Names the list of choices for screen readers, such as "Levels". */
  listLabel: string;
  /** Include the "All" choice. One of them is the current one. */
  choices: Choice[];
};

/**
 * Looks like a select, and is a list of links: each choice has its own address, and it works before the page's script
 * does, or without it.
 */
export function PickMenu({ label, listLabel, choices }: PickMenuProps) {
  const box = useRef<HTMLDetailsElement>(null);
  const current = choices.find((choice) => choice.current) ?? choices[0];
  const close = () => box.current?.removeAttribute("open");
  useEffect(() => {
    const outside = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !box.current?.open) return;
      close();
      box.current.querySelector("summary")?.focus();
    };
    addEventListener("pointerdown", outside);
    addEventListener("focusin", outside);
    addEventListener("keydown", escape);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("focusin", outside);
      removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <details ref={box} className="group relative min-w-0 max-sm:flex-1">
      <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 py-1 text-ui whitespace-nowrap pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        <span className="sr-only">{`${label}: `}</span>
        <span className="min-w-0 truncate">{current?.label}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <nav aria-label={listLabel} className="absolute top-full left-0 z-30 mt-1 w-max max-w-[min(18rem,calc(100vw-2rem))] min-w-full rounded-lg border bg-popover p-1 text-popover-foreground shadow-pop sm:right-0 sm:left-auto">
        <ul>
          {choices.map((choice) => (
            <li key={choice.href}>
              <Link
                href={choice.href}
                onClick={close}
                aria-current={choice.current ? "page" : undefined}
                className={cn(
                  "flex items-baseline justify-between gap-4 rounded-md px-2.5 py-1.5 text-ui -outline-offset-2 pointer-coarse:py-3",
                  choice.current ? "bg-selected font-semibold text-accent-foreground forced-colors:underline" : "hover:bg-muted",
                )}
              >
                <span className="min-w-0">{choice.label}</span>
                {choice.count !== undefined && <span className={cn("text-meta tabular-nums", !choice.current && "text-muted-foreground")}>{choice.count}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
