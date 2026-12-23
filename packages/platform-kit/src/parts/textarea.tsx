"use client";

import { controlClasses } from "#lib/control-classes";
import { useField } from "#lib/field-context";
import { cn } from "#lib/utils";

export type TextareaProps = {
  /** Only for a textarea without a Field around it. */
  label?: string;
  name?: string;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  maxLength?: number;
  rows?: number;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
};

export function Textarea({ label, name, placeholder, value, defaultValue, onValueChange, maxLength, rows, required, disabled, readOnly }: TextareaProps) {
  const field = useField();
  return (
    <textarea
      id={field?.controlId}
      aria-describedby={field?.describedBy}
      aria-invalid={field?.invalid || undefined}
      aria-label={label}
      name={name}
      placeholder={placeholder}
      value={value}
      defaultValue={defaultValue}
      onChange={onValueChange && ((event) => onValueChange(event.target.value))}
      maxLength={maxLength}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      rows={rows}
      className={cn(controlClasses, "block min-h-24 resize-y px-3 py-[9px] leading-normal read-only:bg-muted")}
    />
  );
}
