import type { ReactNode } from "react";
import Link from "#lib/link";
import { Avatar } from "#parts/avatar";

export type HiddenTitleProps = { title: string };

/** The h1 of a page whose content already says to the eye what it is. */
export function HiddenTitle({ title }: HiddenTitleProps) {
  return <h1 className="sr-only">{title}</h1>;
}

export type ResultsHeaderProps = {
  /** What is shown, such as "2 courses for “git”", or a member's name. */
  title: string;
  /** A member whose courses these are: their name is the title, and the line under it says what is shown. */
  member?: { line: string; image?: string };
  /** The way back to everything. */
  back?: { label: string; href: string };
};

export function ResultsHeader({ title, member, back }: ResultsHeaderProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2 pt-6 data-member:items-center" data-member={member ? "" : undefined}>
      {member && <Avatar name={title} src={member.image} size="xl" decorative />}
      <div className="min-w-0">
        <h2 className="text-h2 wrap-anywhere">{title}</h2>
        {member && <p className="text-muted-foreground">{member.line}</p>}
      </div>
      {back && (
        <Link href={back.href} className="ml-auto rounded-sm py-0.5 font-semibold text-primary underline underline-offset-4 pointer-coarse:py-3">
          {back.label}
        </Link>
      )}
    </div>
  );
}

export type NothingFoundProps = {
  /** What was asked for and isn't there. */
  message: string;
  /** The ways out: ButtonLinks. */
  actions: ReactNode;
};

export function NothingFound({ message, actions }: NothingFoundProps) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-4 py-12">
      <h2 className="text-read font-normal tracking-normal wrap-anywhere">{message}</h2>
      <div className="flex min-w-0 flex-wrap gap-3">{actions}</div>
    </div>
  );
}
