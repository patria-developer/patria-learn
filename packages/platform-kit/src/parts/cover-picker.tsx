"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup as Base } from "@base-ui/react/radio-group";
import { useId } from "react";
import { coverKinds, type CoverKind } from "#lib/covers";
import { CourseCover } from "#parts/course-cover";

export type CoverPickerProps = {
  value: CoverKind;
  onValueChange: (cover: CoverKind) => void;
  label?: string;
};

/** A word for each, so a cover isn't told from the others by color alone. */
const words: Record<CoverKind, string> = { indigo: "Indigo", sky: "Sky blue", soft: "Neutral", close: "White on indigo" };

export function CoverPicker({ value, onValueChange, label = "Cover" }: CoverPickerProps) {
  const id = useId();
  return (
    <div className="@container flex min-w-0 flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-semibold">
        {label}
      </span>
      <Base
        aria-labelledby={`${id}-label`}
        value={value}
        onValueChange={(next) => {
          const kind = coverKinds.find((one) => one === next);
          if (kind) onValueChange(kind);
        }}
        className="grid grid-cols-2 gap-2.5 @xl:grid-cols-4"
      >
        {coverKinds.map((kind) => (
          <label
            key={kind}
            className="flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-lg border border-input bg-card has-data-checked:border-primary has-data-checked:ring-2 has-data-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-ring"
          >
            <CourseCover kind={kind} />
            <span className="flex items-center gap-2 border-t px-2.5 py-2 text-sm font-semibold">
              <Radio.Root value={kind} aria-labelledby={`${id}-${kind}`} className="grid size-[18px] shrink-0 place-items-center rounded-full border border-primary bg-card">
                <Radio.Indicator className="size-2 rounded-full border-4 border-primary" />
              </Radio.Root>
              <span id={`${id}-${kind}`} className="min-w-0">
                {words[kind]}
              </span>
            </span>
          </label>
        ))}
      </Base>
    </div>
  );
}
