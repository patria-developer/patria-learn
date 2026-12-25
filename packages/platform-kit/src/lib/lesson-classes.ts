/**
 * How the blocks of a lesson look. The one home: the parts on the lesson page and the editor's text both use these.
 */
export const lessonBodyClasses =
  // About 70 letters a line. Headings get more room above them, so they stand with what follows.
  "flex max-w-[34.5rem] min-w-0 flex-col gap-4 text-read leading-[1.7] [&_h2:not(:first-child)]:mt-4 [&_h3:not(:first-child)]:mt-2 [&_h3]:text-read [&_:is(h2,h3)]:scroll-mt-6 " +
  // As in the editor: every space counts, a long word breaks, and an empty line has a line's height.
  "[&_:is(p,h2,h3)]:whitespace-pre-wrap [&_:is(p,h2,h3)]:wrap-break-word [&_:is(p,h2,h3):empty]:min-h-[1lh]";
/** What `Text` gives a paragraph on the lesson page. */
export const paragraphClasses = "min-w-0 text-read";
/** Heading sizes. A lesson uses `lg` for a heading and `md` for a small one. */
export const headingSizes = { xl: "text-title", lg: "text-h2", md: "text-card-title", sm: "text-read" };
// A list deep inside others would push the page sideways on a phone. So a step in is never more than a part of the
// width that is left, and from the sixth list on there is no step any more.
export const listClasses = "min-w-0 space-y-1.5 [&>li>*+*]:mt-1.5 [:is(ul,ol)_:is(ul,ol)_:is(ul,ol)_:is(ul,ol)_:is(ul,ol)_&]:ps-0";
export const bulletListClasses = "list-disc ps-[min(1.25rem,15%)]";
export const numberedListClasses = "list-decimal ps-[min(1.75rem,15%)]";
export const codeBlockClasses = "max-w-full min-w-0 overflow-x-auto rounded-lg bg-code px-4 py-3.5 font-mono text-meta leading-[1.65] text-code-foreground print:break-inside-avoid print:border print:wrap-anywhere print:whitespace-pre-wrap";
export const inlineCodeClasses = "rounded-sm bg-muted px-[5px] py-px font-mono text-ui [:is(h2,h3)_&]:[font-size:inherit]";
export const calloutClasses = "print:break-inside-avoid print:border min-w-0 whitespace-pre-wrap wrap-break-word empty:min-h-[calc(1lh+1.5rem)] rounded-leaf bg-accent px-3.5 py-3 text-read text-accent-foreground [&_a]:text-accent-foreground [&_code]:bg-accent-foreground/14 [&_p+p]:mt-2";
export const linkClasses = "rounded-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2";
// The font has no italics, so the browser slants it, and the last letter leans into the space after it.
export const emphasisClasses = "pr-[0.12em]";
