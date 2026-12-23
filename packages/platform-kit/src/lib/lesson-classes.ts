/**
 * How the blocks of a lesson look. The one home: the parts on the lesson page and the editor's text both use these.
 */
export const lessonBodyClasses =
  "flex max-w-[62ch] min-w-0 flex-col gap-3.5 leading-relaxed [&_:is(h2,h3):not(:first-child)]:mt-3 " +
  // As in the editor: every space counts, a long word breaks, and an empty line has a line's height.
  "[&_:is(p,h2,h3)]:whitespace-pre-wrap [&_:is(p,h2,h3)]:wrap-break-word [&_:is(p,h2,h3):empty]:min-h-[1lh]";
/** What `Text` gives a paragraph on the lesson page. */
export const paragraphClasses = "min-w-0 text-base";
/** Heading sizes. A lesson uses `lg` for a heading and `md` for a small one. */
export const headingSizes = { xl: "text-[32px]", lg: "text-2xl", md: "text-xl", sm: "text-[17px]" };
export const listClasses = "min-w-0 space-y-1.5 [&>li>*+*]:mt-1.5";
export const bulletListClasses = "list-disc ps-5";
export const numberedListClasses = "list-decimal ps-7";
export const codeBlockClasses = "max-w-full min-w-0 overflow-x-auto rounded-lg bg-code px-4 py-3.5 font-mono text-[13.5px] leading-[1.65] text-code-foreground";
export const inlineCodeClasses = "rounded-sm bg-muted px-[5px] py-px font-mono text-[0.9em]";
export const calloutClasses = "min-w-0 whitespace-pre-wrap wrap-break-word empty:min-h-[calc(1lh+1.5rem)] rounded-leaf bg-accent px-3.5 py-3 text-[15px] text-accent-foreground [&_a]:text-accent-foreground [&_code]:bg-accent-foreground/14 [&_p+p]:mt-2";
export const linkClasses = "rounded-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2";
// The font has no italics, so the browser slants it, and the last letter leans into the space after it.
export const emphasisClasses = "pr-[0.12em]";
