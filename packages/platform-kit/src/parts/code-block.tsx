"use client";

import { useEffect, useRef, useState } from "react";
import { useScript } from "#lib/in-browser";
import { codeBlockClasses, inlineCodeClasses } from "#lib/lesson-classes";

export type CodeBlockProps = {
  code: string;
  /** Names the box for screen readers, such as "Terminal commands". */
  label?: string;
};

/** Code in a box that scrolls sideways, with a button that copies it where the page's script works. */
export function CodeBlock({ code, label = "Code" }: CodeBlockProps) {
  const script = useScript();
  const block = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState<boolean>();
  useEffect(() => {
    if (copied === undefined) return;
    const back = setTimeout(() => setCopied(undefined), 1800);
    return () => clearTimeout(back);
  }, [copied]);

  const copy = async () => {
    const done = await write(code);
    // The code is selected instead, so the keyboard can copy it.
    if (!done) getSelection()?.selectAllChildren(block.current!);
    setCopied(done);
  };

  return (
    // data-wide: a lesson lets this box be wider than its text.
    <div data-wide="" className="grid max-w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start rounded-lg bg-code print:block print:bg-transparent">
      {/* Focusable so a keyboard can scroll a long line. Code runs left to right, also in an Arabic lesson. */}
      <pre ref={block} dir="ltr" role="group" aria-label={label} tabIndex={0} className={codeBlockClasses}>
        <code>{code}</code>
      </pre>
      {script && (
        <button
          type="button"
          onClick={copy}
          className="m-2.5 ml-0 min-h-7 min-w-14 cursor-pointer rounded-lg border border-code-foreground/35 px-2.5 text-meta font-semibold text-code-foreground hover:bg-code-foreground/10 focus-visible:outline-code-foreground pointer-coarse:min-h-11 print:hidden"
        >
          {copied === undefined ? "Copy" : copied ? "Copied" : "Press Ctrl+C"}
        </button>
      )}
      {script && (
        <span role="status" className="sr-only">
          {copied === undefined ? "" : copied ? "Copied" : "The code is selected. Press Ctrl+C to copy it."}
        </span>
      )}
    </div>
  );
}

/** With the old way where the browser doesn't let a page use the clipboard, such as on a plain http address. */
async function write(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  area.className = "fixed top-0 left-0 opacity-0";
  document.body.append(area);
  area.select();
  let done = false;
  try {
    done = document.execCommand("copy");
  } catch {}
  area.remove();
  return done;
}

/** A command or a name from code, inside a sentence. */
export function InlineCode({ children }: { children: string }) {
  return <code dir="ltr" className={inlineCodeClasses}>{children}</code>;
}
