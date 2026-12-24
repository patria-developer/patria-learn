"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup as Base } from "@base-ui/react/radio-group";
import { useId } from "react";
import { useField } from "#lib/field-context";

export type RadioOption = { value: string; label: string; hint?: string; disabled?: boolean };

export type RadioGroupProps = {
  /** Only for a group without a Field around it. */
  label?: string;
  options: RadioOption[];
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
};

export function RadioGroup({ label, options, name, value, defaultValue, onValueChange, required, disabled }: RadioGroupProps) {
  const id = useId();
  const field = useField();
  return (
    <Base
      id={field?.controlId}
      aria-label={label}
      aria-labelledby={field?.labelId}
      aria-describedby={field?.describedBy}
      aria-invalid={field?.invalid || undefined}
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      required={required}
      disabled={disabled}
      className="grid grid-cols-1 gap-2.5"
    >
      {options.map((option, index) => (
        <label key={option.value} className="flex cursor-pointer items-start gap-2.5 text-[0.9375rem] leading-snug has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50">
          <Radio.Root
            value={option.value}
            disabled={option.disabled}
            aria-labelledby={`${id}-${index}`}
            aria-describedby={option.hint ? `${id}-${index}-hint` : undefined}
            className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full border border-primary bg-card"
          >
            <Radio.Indicator className="size-2 rounded-full border-4 border-primary" />
          </Radio.Root>
          <span className="min-w-0">
            <span id={`${id}-${index}`}>{option.label}</span>
            {option.hint && (
              <span id={`${id}-${index}-hint`} className="block text-[0.8125rem] text-muted-foreground">
                {option.hint}
              </span>
            )}
          </span>
        </label>
      ))}
    </Base>
  );
}
