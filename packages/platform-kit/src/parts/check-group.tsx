"use client";

import { Checkbox } from "@base-ui/react/checkbox";
import { CheckboxGroup } from "@base-ui/react/checkbox-group";
import { Check } from "lucide-react";
import { useId } from "react";
import { useField } from "#lib/field-context";

export type CheckGroupProps = {
  /** Only for a group without a Field around it. */
  label?: string;
  options: { value: string; label: string }[];
  value: string[];
  onValueChange: (value: string[]) => void;
  /** With this many checked, the others can't be. Say how many in the `help` of the Field. */
  most?: number;
};

/** Pick several of a few, all in sight. */
export function CheckGroup({ label, options, value, onValueChange, most = Infinity }: CheckGroupProps) {
  const id = useId();
  const field = useField();
  return (
    <CheckboxGroup
      id={field?.controlId}
      aria-label={label}
      aria-labelledby={field?.labelId}
      aria-describedby={field?.describedBy}
      value={value}
      onValueChange={onValueChange}
      className="grid grid-cols-[repeat(auto-fill,minmax(min(11rem,100%),1fr))] gap-x-4 gap-y-2.5"
    >
      {options.map((option, index) => (
        <label key={option.value} className="flex min-w-0 cursor-pointer items-start gap-2.5 text-ui leading-snug has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50 pointer-coarse:py-1.5">
          <Checkbox.Root
            value={option.value}
            disabled={value.length >= most && !value.includes(option.value)}
            aria-labelledby={`${id}-${index}`}
            className="mt-px grid size-[18px] shrink-0 place-items-center rounded-sm border border-primary bg-card data-checked:bg-primary data-checked:text-primary-foreground"
          >
            <Checkbox.Indicator render={<Check aria-hidden="true" strokeWidth={3} className="size-3.5" />} />
          </Checkbox.Root>
          <span id={`${id}-${index}`} className="min-w-0 wrap-anywhere">
            {option.label}
          </span>
        </label>
      ))}
    </CheckboxGroup>
  );
}
