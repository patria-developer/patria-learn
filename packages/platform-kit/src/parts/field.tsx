"use client";

import { useId, type ReactNode } from "react";
import { FieldContext } from "#lib/field-context";

export type FieldProps = {
  label: string;
  help?: string;
  /** What is wrong and what to do. Shown in red and read out with the control. */
  error?: string;
  /** Under the control at the right end, such as how many letters are left. */
  count?: string;
  /** For the control, when something has to find it. */
  id?: string;
  /** One Input, Textarea, Select, RadioGroup or CheckGroup. */
  children: ReactNode;
};

export function Field({ label, help, error, count, id: given, children }: FieldProps) {
  const id = useId();
  const controlId = given ?? `${id}-control`;
  const describedBy = [error && `${id}-error`, help && `${id}-help`, count && `${id}-count`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label id={`${id}-label`} htmlFor={controlId} className="text-ui font-semibold">
        {label}
      </label>
      <FieldContext value={{ controlId, labelId: `${id}-label`, describedBy, invalid: Boolean(error) }}>{children}</FieldContext>
      {error && (
        <p id={`${id}-error`} className="text-meta font-semibold text-destructive">
          {error}
        </p>
      )}
      {(help || count) && (
        <div className="flex min-w-0 justify-between gap-4 text-meta text-muted-foreground">
          {help && <p id={`${id}-help`}>{help}</p>}
          {count && (
            <p id={`${id}-count`} className="ml-auto shrink-0 tabular-nums">
              {count}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
