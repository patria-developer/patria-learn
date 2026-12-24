"use client";

import { Select as Base } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { controlClasses, itemClasses, popupClasses } from "#lib/control-classes";
import { useField } from "#lib/field-context";
import { usePortalContainer } from "#lib/mode";
import { cn } from "#lib/utils";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = {
  /** Only for a select without a Field around it. */
  label?: string;
  options: SelectOption[];
  placeholder?: string;
  name?: string;
  value?: string | null;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
};

export function Select({ label, options, placeholder = "Choose one", name, value, defaultValue, onValueChange, required, disabled }: SelectProps) {
  const container = usePortalContainer();
  const field = useField();
  return (
    <Base.Root
      id={field?.controlId}
      items={options}
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      required={required}
      disabled={disabled}
    >
      <Base.Trigger
        aria-label={label}
        aria-labelledby={field?.labelId}
        aria-describedby={field?.describedBy}
        aria-invalid={field?.invalid || undefined}
        className={cn(controlClasses, "flex min-h-[2.375rem] items-center justify-between gap-2 px-3 py-1 text-left data-placeholder:text-muted-foreground data-disabled:cursor-not-allowed data-disabled:opacity-50")}>
        <Base.Value placeholder={placeholder} className="min-w-0" />
        <Base.Icon render={<ChevronDown aria-hidden="true" className="size-4 shrink-0" />} />
      </Base.Trigger>
      <Base.Portal container={container}>
        <Base.Positioner sideOffset={4} alignItemWithTrigger={false} className="z-50">
          <Base.Popup className={cn(popupClasses, "max-h-(--available-height) w-(--anchor-width) min-w-[min(12.5rem,calc(100vw-16px))] overflow-y-auto")}>
            <Base.List>
              {options.map((option) => (
                <Base.Item key={option.value} value={option.value} disabled={option.disabled} className={cn(itemClasses, "justify-between")}>
                  <Base.ItemText className="min-w-0">{option.label}</Base.ItemText>
                  <Base.ItemIndicator render={<Check aria-hidden="true" className="size-3.5 shrink-0" />} />
                </Base.Item>
              ))}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
