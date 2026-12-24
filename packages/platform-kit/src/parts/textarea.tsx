"use client";

import { useId } from "react";
import { controlClasses } from "#lib/control-classes";
import { useTypedEarly } from "#lib/early";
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
  /** For text that is stored as one line: Enter and pasted line breaks become a space. */
  oneLine?: boolean;
};

export function Textarea({ label, name, placeholder, value, defaultValue, onValueChange, maxLength, rows, required, disabled, readOnly, oneLine }: TextareaProps) {
  const field = useField();
  const own = useId();
  const id = field?.controlId ?? own;
  useTypedEarly(id, value, onValueChange && ((typed) => onValueChange(oneLine ? typed.replaceAll("\n", " ") : typed)));
  return (
    <textarea
      // What the browser puts back after a reload isn't what the page has.
      autoComplete="off"
      id={id}
      aria-describedby={field?.describedBy}
      aria-invalid={field?.invalid || undefined}
      aria-label={label}
      name={name}
      placeholder={placeholder}
      value={value}
      defaultValue={defaultValue}
      onChange={
        onValueChange || oneLine
          ? (event) => {
              const field = event.target;
              if (oneLine && field.value.includes("\n")) {
                // One break, one space, so the cursor stays where it was.
                const { selectionStart, selectionEnd } = field;
                field.value = field.value.replaceAll("\n", " ");
                field.setSelectionRange(selectionStart, selectionEnd);
              }
              onValueChange?.(field.value);
            }
          : undefined
      }
      maxLength={maxLength}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      rows={rows}
      className={cn(controlClasses, "block min-h-24 resize-y px-3 py-[9px] leading-normal read-only:bg-muted")}
    />
  );
}
