"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { useTypedEarly } from "#lib/early";

export type TitleInputProps = {
  /** Its name, read out by screen readers and shown while it is empty. */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  maxLength?: number;
  readOnly?: boolean;
  /** Enter, or the down arrow at the end: on to what comes after the title. */
  onNext?: () => void;
  /** What is wrong and what to do. */
  error?: string;
  /** Why it can't be changed here. */
  help?: string;
  /** A small line under the title, such as where in a course this is. */
  under?: string;
  /** The title of what this is in, such as a chapter. It follows `under`, and keeps its own direction. */
  within?: string;
};

/**
 * A title written as the title it becomes: the size of a page's title, no box, and as many lines as it needs. A line at
 * its left shows where the cursor is. It is stored as one line, so a line break becomes a space.
 */
export function TitleInput({ label, value, onValueChange, maxLength, readOnly, onNext, error, help, under, within }: TitleInputProps) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  useTypedEarly(id, value, (typed) => onValueChange(typed.replaceAll("\n", " ")));
  // Browsers without field-sizing get the height from here.
  useLayoutEffect(() => {
    const fit = () => {
      const element = field.current!;
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    };
    fit();
    const watch = new ResizeObserver(([entry]) => entry && requestAnimationFrame(() => field.current && fit()));
    watch.observe(field.current!.parentElement!);
    void document.fonts?.ready.then(() => field.current && fit());
    return () => watch.disconnect();
  }, [value]);
  const note = error ?? help;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <textarea
        ref={field}
        id={id}
        rows={1}
        dir="auto"
        // What the browser puts back after a reload isn't what the page has.
        autoComplete="off"
        aria-label={label}
        aria-describedby={note ? `${id}-note` : undefined}
        aria-invalid={error ? true : undefined}
        placeholder={label}
        value={value}
        maxLength={maxLength}
        readOnly={readOnly}
        onChange={(event) => onValueChange(event.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          const field = event.currentTarget;
          if (event.key !== "Enter" && !(event.key === "ArrowDown" && field.selectionStart === field.value.length)) return;
          event.preventDefault();
          onNext?.();
        }}
        className="block w-full resize-none overflow-hidden border-0 bg-transparent p-0 pb-0.5 text-title font-extrabold text-foreground outline-hidden [field-sizing:content] wrap-anywhere focus-visible:-ml-4 focus-visible:w-[calc(100%+1rem)] focus-visible:border-l-[3px] focus-visible:border-ring focus-visible:pl-[13px] focus-visible:outline-hidden"
      />
      {note && (
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={error ? "text-meta font-semibold text-destructive" : "text-meta text-muted-foreground"}>
          {note}
        </p>
      )}
      {under && (
        <p className="mt-1 text-ui text-muted-foreground wrap-anywhere">
          {under}
          {within && (
            <>
              {", "}
              <bdi>{within}</bdi>
            </>
          )}
        </p>
      )}
    </div>
  );
}
