"use client";

import { Field } from "@patria/platform-kit/parts/field";
import { Input } from "@patria/platform-kit/parts/input";
import { CoverPicker } from "@patria/platform-kit/parts/cover-picker";
import { RadioGroup } from "@patria/platform-kit/parts/radio-group";
import { Select } from "@patria/platform-kit/parts/select";
import { Textarea } from "@patria/platform-kit/parts/textarea";
import { useLayoutEffect, useRef } from "react";
import { limits } from "@/limits";
import { coverKind } from "../cover";

export type Level = "Beginner" | "Intermediate" | "Advanced";
export type Details = { title: string; description: string; level: Level; topicId: number; cover: string };
export type Topic = { id: number; name: string };

const levels = [
  { value: "Beginner", label: "Beginner", hint: "No experience needed." },
  { value: "Intermediate", label: "Intermediate", hint: "Readers know the basics." },
  { value: "Advanced", label: "Advanced", hint: "Readers have done this for a while." },
];

/** The fields about a course, the same when it's made and later. `topicId` 0 means none is picked yet. */
export function DetailFields({ value, onChange, topics, errors = {} }: { value: Details; onChange: (value: Details) => void; topics: Topic[]; errors?: { title?: string; topic?: string } }) {
  // Two fields can change between two drawings: both were typed in before the page's script worked.
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  const set = (part: Partial<Details>) => onChange((latest.current = { ...latest.current, ...part }));
  return (
    <>
      <Field label="Title" error={errors.title}>
        <Input value={value.title} maxLength={limits.title} onValueChange={(title) => set({ title })} autoComplete="off" />
      </Field>
      <Field label="Short description" help="What will people be able to do after this course? Readers see it in the catalog. A course needs one before it can be published.">
        <Textarea value={value.description} maxLength={limits.description} rows={3} oneLine onValueChange={(description) => set({ description })} />
      </Field>
      <Field label="Level">
        <RadioGroup options={levels} value={value.level} onValueChange={(level) => set({ level: level as Level })} />
      </Field>
      <Field label="Topic" error={errors.topic}>
        <Select options={topics.map((topic) => ({ value: String(topic.id), label: topic.name }))} value={value.topicId ? String(value.topicId) : null} onValueChange={(topic) => set({ topicId: Number(topic) })} />
      </Field>
      <CoverPicker value={coverKind(value.cover) ?? "indigo"} onValueChange={(cover) => set({ cover })} />
    </>
  );
}
