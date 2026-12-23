export type CodeBlockProps = {
  code: string;
  /** Names the box for screen readers, such as "Terminal commands". */
  label?: string;
};

export function CodeBlock({ code, label = "Code" }: CodeBlockProps) {
  return (
    // Focusable so a keyboard can scroll a long line. Code runs left to right, also in an Arabic lesson.
    <pre dir="ltr" role="group" aria-label={label} tabIndex={0} className="max-w-full min-w-0 overflow-x-auto rounded-lg bg-code px-4 py-3.5 font-mono text-[13.5px] leading-[1.65] text-code-foreground">
      <code>{code}</code>
    </pre>
  );
}

/** A command or a name from code, inside a sentence. */
export function InlineCode({ children }: { children: string }) {
  return <code dir="ltr" className="rounded-sm bg-muted px-[5px] py-px font-mono text-[0.9em]">{children}</code>;
}
