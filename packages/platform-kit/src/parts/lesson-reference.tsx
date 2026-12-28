import { ArrowUpRight, BookOpen, CodeXml, Newspaper, Presentation, SquarePlay, Wrench } from "lucide-react";
import { useId } from "react";

/** What a reference can lead to: what the kind is called, and its sign. */
export const referenceKinds = {
  article: { name: "Article", Icon: Newspaper },
  docs: { name: "Documentation", Icon: BookOpen },
  repo: { name: "Code", Icon: CodeXml },
  video: { name: "Video", Icon: SquarePlay },
  slides: { name: "Slides", Icon: Presentation },
  tool: { name: "Tool", Icon: Wrench },
} as const;

export type ReferenceKind = keyof typeof referenceKinds;

export type Reference = {
  /** Where the card leads: a whole web address. */
  url: string;
  title: string;
  /** Why it's worth opening. May be empty. */
  description: string;
  kind: ReferenceKind;
};

/** The site an address is on, as readers know it: "git-scm.com". */
export function siteOf(address: string) {
  try {
    return new URL(address).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * A card in a lesson that leads to a page on another site. The whole card is the link. It always names the site, so a
 * reader knows where they go before they press, also one who goes from link to link with a screen reader. On paper it
 * shows the whole address.
 */
export function LessonReference({ url, title, description, kind }: Reference) {
  const { name, Icon } = referenceKinds[kind];
  const site = siteOf(url);
  const where = useId();
  return (
    <div className="relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3.5 rounded-leaf bg-muted p-3.5 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring print:break-inside-avoid print:border">
      <span aria-hidden="true" className="grid size-11 place-items-center rounded-lg bg-accent text-accent-foreground forced-colors:border">
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        {/* dir="auto": the words take their side from what they say. */}
        <p dir="auto" className="text-read leading-snug font-extrabold wrap-anywhere">
          <a href={url} rel="nofollow noopener noreferrer" aria-describedby={where} className="underline decoration-1 underline-offset-4 outline-none after:absolute after:inset-0 hover:decoration-2">
            {title || site}
          </a>
        </p>
        {description && (
          <p dir="auto" className="text-ui leading-snug wrap-anywhere">
            {description}
          </p>
        )}
        <p id={where} className="text-meta text-muted-foreground wrap-anywhere">
          {name}, <bdi className="print:hidden">{site}</bdi>
          <bdi className="hidden print:inline">{url}</bdi>
        </p>
      </div>
      <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground print:hidden" />
    </div>
  );
}
