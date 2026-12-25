import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type StateMessageProps = {
  kind: "empty" | "error" | "refused" | "not-found";
  /** What is going on, in one line. */
  title: string;
  /** What to do next, or who can open it. */
  description?: string;
  /** The way on: what the reader can do about it. */
  action?: ReactNode;
  headingLevel?: 1 | 2 | 3;
  /** It stands instead of a whole page, with the logo's shapes beside the words. So it does by itself with `headingLevel` 1. */
  whole?: boolean;
};

/*
 * The logo's three shapes. Not there: the leaf is only its outline. Failed: the leaf has slipped. Refused: the leaf is
 * locked.
 */
const leaf = "M198 385V229a90 90 0 0 1 90-90h110a46 46 0 0 1 46 46v114a86 86 0 0 1-86 86z";
const block = "M198 453a44 44 0 0 1 44-44h78v82a40 40 0 0 1-40 40h-42a40 40 0 0 1-40-40z";

function Drawing({ kind }: { kind: StateMessageProps["kind"] }) {
  return (
    <svg viewBox="0 0 640 640" className="block size-28 min-[56rem]:h-auto min-[56rem]:w-[min(18rem,45%)]">
      <rect width="640" height="640" rx="140" className="fill-brand" />
      {kind === "not-found" || kind === "empty" ? (
        <path d={leaf} fill="none" strokeWidth="12" strokeDasharray="30 24" strokeLinecap="round" className="stroke-brand-sky" />
      ) : (
        <path d={leaf} transform={kind === "error" ? "rotate(16 198 385)" : undefined} className="fill-brand-sky" />
      )}
      <path d={block} transform={kind === "error" ? "translate(96 28) rotate(-12 259 470)" : undefined} className="fill-brand-white" />
      {kind === "refused" && (
        <g fill="none" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" className="stroke-brand-ink">
          <rect x="272" y="254" width="100" height="78" rx="16" className="fill-brand-ink" />
          <path d="M294 254v-26a28 28 0 0 1 56 0v26" />
        </g>
      )}
    </svg>
  );
}

/** Calmer in dark: a red edge instead of a red ground. */
const grounds = { empty: "bg-muted", "not-found": "bg-muted", error: "bg-[light-dark(var(--destructive-soft),var(--muted))] shadow-[inset_0_0_0_2px_light-dark(transparent,var(--destructive-soft))]", refused: "bg-accent" };

/** For the empty, error, refused and not-found states of a screen or a list. */
export function StateMessage({ kind, title, description, action, headingLevel = 2, whole = headingLevel === 1 }: StateMessageProps) {
  const Title = `h${headingLevel}` as const;
  const role = kind === "error" ? "alert" : undefined;
  if (!whole) {
    // One look for every list with nothing in it: the words at the left, and no box.
    return (
      <div role={role} className="flex w-full max-w-160 min-w-0 flex-col items-start gap-4 py-10 text-read">
        <div className="flex max-w-full min-w-0 flex-col gap-1">
          <Title className="max-w-full text-read">{title}</Title>
          {description && <p className="max-w-full text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="flex max-w-full flex-wrap gap-3">{action}</div>}
      </div>
    );
  }
  return (
    <div role={role} className="grid w-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-start items-center gap-8 min-[56rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] min-[56rem]:content-stretch min-[56rem]:gap-x-16">
      <div className="flex max-w-152 min-w-0 flex-col items-start gap-3">
        <Title className="max-w-full text-title">{title}</Title>
        {description && <p className="max-w-full text-read text-muted-foreground">{description}</p>}
        {action && <div className="mt-3 flex max-w-full flex-wrap gap-3">{action}</div>}
      </div>
      {/* In high contrast the ground is gone and the edge stays clear: the drawing says nothing the words don't. */}
      <div aria-hidden="true" className={cn("grid min-h-44 place-items-center self-stretch rounded-leaf-front min-[56rem]:min-h-88", grounds[kind])}>
        <Drawing kind={kind} />
      </div>
    </div>
  );
}
