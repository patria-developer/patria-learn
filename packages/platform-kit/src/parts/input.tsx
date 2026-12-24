"use client";

import { Input as BaseInput } from "@base-ui/react/input";
import { controlClasses } from "#lib/control-classes";
import { useField } from "#lib/field-context";
import { cn } from "#lib/utils";

export type InputProps = {
  /** Only for an input without a Field around it. */
  label?: string;
  type?: "text" | "email" | "url" | "password" | "search" | "number";
  name?: string;
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  maxLength?: number;
  autoComplete?: string;
  autoFocus?: boolean;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
};

export function Input({ label, type = "text", name, placeholder, value, defaultValue, onValueChange, maxLength, autoComplete, autoFocus, required, disabled, readOnly }: InputProps) {
  const field = useField();
  return (
    <BaseInput
      id={field?.controlId}
      aria-describedby={field?.describedBy}
      aria-invalid={field?.invalid || undefined}
      aria-label={label}
      type={type}
      name={name}
      placeholder={placeholder}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange && ((next) => onValueChange(next))}
      maxLength={maxLength}
      autoComplete={autoComplete}
      autoFocus={autoFocus}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      className={cn(controlClasses, "h-[2.375rem] px-3 read-only:bg-muted")}
    />
  );
}
