"use client";

import { useId, type ReactNode } from "react";
import { FieldContext } from "#lib/field-context";

export type FieldProps = {
  label: string;
  help?: string;
  /** What is wrong and what to do. Shown in red and read out with the control. */
  error?: string;
  /** One Input, Textarea, Select or RadioGroup. */
  children: ReactNode;
};

export function Field({ label, help, error, children }: FieldProps) {
  const id = useId();
  const controlId = `${id}-control`;
  const describedBy = [error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label id={`${id}-label`} htmlFor={controlId} className="text-sm font-semibold">
        {label}
      </label>
      <FieldContext value={{ controlId, labelId: `${id}-label`, describedBy, invalid: Boolean(error) }}>{children}</FieldContext>
      {error && (
        <p id={`${id}-error`} className="text-[0.8125rem] font-semibold text-destructive">
          {error}
        </p>
      )}
      {help && (
        <p id={`${id}-help`} className="text-[0.8125rem] text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}
