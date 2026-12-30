"use client";

import { Combobox as Base } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { controlClasses, itemClasses, popupClasses } from "#lib/control-classes";
import { useField } from "#lib/field-context";
import { usePortalContainer } from "#lib/mode";
import { cn } from "#lib/utils";

export type SearchOption = {
  value: string;
  label: string;
  /** Other words it is found by, such as the country of a city. They aren't shown. */
  also?: string;
};

export type SearchSelectProps = {
  /** Only for one without a Field around it. */
  label?: string;
  options: SearchOption[];
  /** Names the box to type in, such as "Find a time zone". */
  searchLabel: string;
  placeholder?: string;
  value: string | null;
  onValueChange: (value: string) => void;
  disabled?: boolean;
};

/** A Select for a long list: it opens with a box to type in, and shows what fits. */
export function SearchSelect({ label, options, searchLabel, placeholder = "Choose one", value, onValueChange, disabled }: SearchSelectProps) {
  const container = usePortalContainer();
  const field = useField();
  const { contains } = Base.useFilter();
  // A value that is no longer offered still shows, by its own name.
  const chosen = value === null ? null : (options.find((option) => option.value === value) ?? { value, label: value });
  return (
    <Base.Root
      items={options}
      value={chosen}
      onValueChange={(next: SearchOption | null) => {
        if (next) onValueChange(next.value);
      }}
      isItemEqualToValue={(one, other) => one?.value === other?.value}
      filter={(option: SearchOption, words) => contains(option, words, ({ label, also }) => `${label} ${also ?? ""}`)}
      autoHighlight
      disabled={disabled}
    >
      <Base.Trigger
        id={field?.controlId}
        aria-label={label}
        aria-labelledby={field?.labelId}
        aria-describedby={field?.describedBy}
        aria-invalid={field?.invalid || undefined}
        className={cn(controlClasses, "flex min-h-[2.375rem] items-center justify-between gap-2 px-3 py-1 text-left data-disabled:cursor-not-allowed data-disabled:opacity-50")}
      >
        <span className={cn("min-w-0 wrap-anywhere", !chosen && "text-muted-foreground")}>{chosen?.label ?? placeholder}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </Base.Trigger>
      <Base.Portal container={container}>
        <Base.Positioner sideOffset={4} className="z-50">
          <Base.Popup aria-label={searchLabel} className={cn(popupClasses, "flex max-h-[min(22rem,var(--available-height))] w-(--anchor-width) min-w-[min(15rem,calc(100vw-16px))] flex-col gap-1")}>
            <Base.Input aria-label={searchLabel} placeholder={searchLabel} className={cn(controlClasses, "h-[2.375rem] shrink-0 px-3")} />
            <Base.Empty className="px-2 text-ui text-muted-foreground not-empty:py-2">Nothing found. Try fewer letters.</Base.Empty>
            <Base.List className="min-h-0 overflow-y-auto">
              {(option: SearchOption) => (
                <Base.Item key={option.value} value={option} className={cn(itemClasses, "justify-between")}>
                  <span className="min-w-0 wrap-anywhere">{option.label}</span>
                  <Base.ItemIndicator render={<Check aria-hidden="true" className="size-3.5 shrink-0" />} />
                </Base.Item>
              )}
            </Base.List>
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
