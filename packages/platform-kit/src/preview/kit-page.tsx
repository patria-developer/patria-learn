"use client";

import type { ReactNode } from "react";
import { ModeScope } from "#parts/mode-scope";
import { Page } from "#parts/page";
import { PageHeader } from "#parts/page-header";
import { Section } from "#parts/section";
import { TextLink } from "#parts/text-link";
import { previews } from "./previews";

const swatches = [
  ["Background", "bg-background text-foreground"],
  ["Card", "bg-card text-card-foreground"],
  ["Popover", "bg-popover text-popover-foreground"],
  ["Primary", "bg-primary text-primary-foreground"],
  ["Secondary", "bg-secondary text-secondary-foreground"],
  ["Accent", "bg-accent text-accent-foreground"],
  ["Muted", "bg-muted text-muted-foreground"],
  ["Destructive", "bg-destructive text-destructive-foreground"],
  ["Code", "bg-code text-code-foreground"],
  ["Brand", "bg-brand text-brand-white"],
] as const;

const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " ");

function BothModes({ children }: { children: () => ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {(["light", "dark"] as const).map((mode) => (
        <div key={mode} className="grid min-w-0 grid-cols-[minmax(0,1fr)] overflow-hidden rounded-lg border">
          <ModeScope mode={mode}>
            <div className="min-w-0 p-4">
              <p className="mb-3 text-[0.78125rem] font-semibold text-muted-foreground">{mode === "light" ? "Light" : "Dark"}</p>
              {children()}
            </div>
          </ModeScope>
        </div>
      ))}
    </div>
  );
}

function Colors() {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {swatches.map(([name, classes]) => (
        <li key={name} className={`flex min-h-16 items-end rounded-md border p-2 text-[0.8125rem] font-semibold ${classes}`}>
          {name}
        </li>
      ))}
    </ul>
  );
}

function Type() {
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[0.78125rem] text-muted-foreground">Plus Jakarta Sans</p>
      <p className="text-[2rem] font-extrabold leading-tight tracking-[-0.025em]">Your first commit</p>
      <p className="text-2xl font-extrabold leading-tight tracking-[-0.025em]">Working with others</p>
      <p className="text-xl font-extrabold leading-tight tracking-[-0.025em]">Chapter 2, lesson 1</p>
      <p>A commit saves a snapshot of your project. You can always go back to it later.</p>
      <p className="text-sm text-muted-foreground">Small text for hints, meta and captions.</p>
    </div>
  );
}

/** Every part of the kit, live, in light and dark. The site shows it at /kit. */
export function KitPage() {
  const names = Object.keys(previews).sort();
  return (
    <Page name="kit" gap="xl">
      <PageHeader title="Kit" description="Every part of the site, live, in light and dark. Pages are built from these and nothing else." />
      <nav aria-label="On this page">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          {["colors", "type", ...names].map((name) => (
            <li key={name}>
              <TextLink href={`#${name}`}>{title(name)}</TextLink>
            </li>
          ))}
        </ul>
      </nav>
      <Section id="colors" title="Colors">
        <BothModes>{() => <Colors />}</BothModes>
      </Section>
      <Section id="type" title="Type">
        <BothModes>{() => <Type />}</BothModes>
      </Section>
      {names.map((name) => {
        const Preview = previews[name]!;
        return (
          <Section key={name} id={name} title={title(name)}>
            <BothModes>{() => <Preview />}</BothModes>
          </Section>
        );
      })}
    </Page>
  );
}
