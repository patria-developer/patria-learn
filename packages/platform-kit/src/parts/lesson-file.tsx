import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { cn } from "#lib/utils";

/** The kinds of file a lesson can offer: the letters on the sheet, and what the kind is called. */
export const fileKinds = {
  pdf: { mark: "PDF", name: "PDF" },
  docx: { mark: "DOC", name: "Word document" },
  txt: { mark: "TXT", name: "Text" },
  md: { mark: "MD", name: "Markdown" },
  csv: { mark: "CSV", name: "CSV table" },
} as const;

export type FileKind = keyof typeof fileKinds;

/** "840 KB", "3.2 MB". Never "0 KB": the smallest file still is one. */
export function fileSize(bytes: number) {
  if (bytes < 999_500) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${String(Math.round(bytes / 100_000) / 10)} MB`;
}

/** "PDF, 3.2 MB" */
export const fileAbout = (kind: FileKind, bytes: number) => `${fileKinds[kind].name}, ${fileSize(bytes)}`;

/** A sheet of paper with a folded corner, and the kind of file on it. */
export function FileSheet({ kind }: { kind: FileKind }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-14 w-11 shrink-0 items-end justify-center rounded-sm bg-brand pb-2 text-meta leading-none font-extrabold tracking-wide text-brand-white [clip-path:polygon(0_0,calc(100%-0.75rem)_0,100%_0.75rem,100%_100%,0_100%)] before:absolute before:top-0 before:right-0 before:size-3 before:rounded-bl-sm before:bg-brand-sky forced-colors:border"
    >
      {fileKinds[kind].mark}
    </span>
  );
}

/**
 * The card of a file: the sheet, what stands beside it, and what can be done with it. On a narrow card the last goes
 * under the rest. The writer's card in the editor is built from this too.
 */
export function FileCard({ kind, action, children }: { kind: FileKind; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="@container min-w-0 print:break-inside-avoid">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 rounded-leaf bg-muted p-3.5 @min-[26rem]:grid-cols-[auto_minmax(0,1fr)_auto] print:border">
        <FileSheet kind={kind} />
        <div className="flex min-w-0 flex-col gap-0.5">{children}</div>
        {action && <div className="col-span-2 flex min-w-0 flex-wrap gap-2 @min-[26rem]:col-span-1 print:hidden">{action}</div>}
      </div>
    </div>
  );
}

export type LessonFileProps = {
  /** Where the file is downloaded from. */
  href: string;
  /** The name readers see. */
  name: string;
  kind: FileKind;
  /** How large the file is. */
  bytes: number;
};

/** A file in a lesson, for readers to download. */
export function LessonFile({ href, name, kind, bytes }: LessonFileProps) {
  const about = fileAbout(kind, bytes);
  const shown = name || "File without a name";
  return (
    <FileCard
      kind={kind}
      action={
        // Its own words first, so someone who says "Download" to their device reaches it.
        <a href={href} download aria-label={`Download ${shown} (${about})`} className={cn(buttonClasses({ variant: "primary" }), "w-full @min-[26rem]:w-auto")}>
          <Download aria-hidden="true" className="size-4 shrink-0" />
          Download
        </a>
      }
    >
      {/* dir="auto": the name takes its side from its own words. */}
      <p dir="auto" className="text-read leading-snug font-extrabold wrap-anywhere">
        {shown}
      </p>
      <p className="text-meta text-muted-foreground">{about}</p>
    </FileCard>
  );
}
