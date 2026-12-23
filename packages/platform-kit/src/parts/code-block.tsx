import { codeBlockClasses, inlineCodeClasses } from "#lib/lesson-classes";

export type CodeBlockProps = {
  code: string;
  /** Names the box for screen readers, such as "Terminal commands". */
  label?: string;
};

export function CodeBlock({ code, label = "Code" }: CodeBlockProps) {
  return (
    // Focusable so a keyboard can scroll a long line. Code runs left to right, also in an Arabic lesson.
    <pre dir="ltr" role="group" aria-label={label} tabIndex={0} className={codeBlockClasses}>
      <code>{code}</code>
    </pre>
  );
}

/** A command or a name from code, inside a sentence. */
export function InlineCode({ children }: { children: string }) {
  return <code dir="ltr" className={inlineCodeClasses}>{children}</code>;
}
