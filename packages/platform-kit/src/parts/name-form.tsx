"use client";

import { useId, useState, type FormEvent } from "react";
import { FieldContext } from "#lib/field-context";
import { Button } from "#parts/button";
import { Input } from "#parts/input";

export type NameFormProps = {
  label: string;
  /** The verb: "Add topic", "Rename". */
  submitLabel: string;
  /** What the button says while it sends: "Adding". */
  busyLabel?: string;
  defaultValue?: string;
  /** What is wrong and what to do. */
  error?: string;
  busy?: boolean;
  /** Only for the one main thing on a screen. */
  primary?: boolean;
  /** Answers true when the name was taken over, and then the field goes back to where it started. */
  onSubmit: (value: string) => Promise<boolean>;
};

/** One field and its button. Enter sends it too. */
export function NameForm({ label, submitLabel, busyLabel, defaultValue = "", error, busy, primary, onSubmit }: NameFormProps) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!busy && (await onSubmit(value))) setValue(defaultValue);
  }

  return (
    <form onSubmit={send} className="flex w-full min-w-0 max-w-[26.25rem] flex-col gap-1.5">
      <label htmlFor={id} className="text-ui font-semibold">
        {label}
      </label>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-[min(100%,12rem)] flex-1">
          <FieldContext value={{ controlId: id, labelId: `${id}-label`, describedBy: error ? `${id}-error` : undefined, invalid: Boolean(error) }}>
            <Input value={value} onValueChange={setValue} autoComplete="off" />
          </FieldContext>
        </div>
        <Button type="submit" variant={primary ? "primary" : "outline"} loading={busy} busyLabel={busyLabel}>
          {submitLabel}
        </Button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-meta font-semibold text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
