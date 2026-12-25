"use client";

import { Search } from "lucide-react";
import { Button } from "#parts/button";
import { Input } from "#parts/input";

export type LessonSearchProps = { value: string; onChange: (value: string) => void };

/** A box to find one lesson among many. It needs the page's script, so without one it isn't there. */
export function LessonSearch({ value, onChange }: LessonSearchProps) {
  return (
    <div
      className="relative min-w-0 [&_input]:pl-9 [@media(scripting:none)]:hidden print:hidden"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !value) return;
        // Or it would also close the sheet the list is in.
        event.preventDefault();
        onChange("");
      }}
    >
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" label="Find a lesson by its title or number" placeholder="Find a lesson" autoComplete="off" value={value} onValueChange={onChange} />
    </div>
  );
}

export type NoLessonFoundProps = { words: string; onShowAll: () => void };

export function NoLessonFound({ words, onShowAll }: NoLessonFoundProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3 px-2 py-2">
      <p className="min-w-0 wrap-anywhere">
        No lesson has “<bdi>{words.trim()}</bdi>” in its title.
      </p>
      <Button size="sm" onClick={onShowAll}>
        Show all lessons
      </Button>
    </div>
  );
}
