"use client";

import { modeScript } from "#lib/page-mode";

/**
 * The head of every page. Its script sets the mode before anything is drawn. Next makes some pages in the browser, such
 * as a course that doesn't exist. The script doesn't run there: ModeSwitch sets the mode, or global-error when there is
 * no header, after a moment of white.
 */
export function ModeHead() {
  return (
    <head>
      {/* The site has its own dark mode. Without this the browser extension Dark Reader paints the light one dark. */}
      <meta name="darkreader-lock" />
      {/* In the browser it is only text: React reports an error for a script that it can't run. */}
      <script type={typeof window === "undefined" ? undefined : "application/json"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: modeScript }} />
    </head>
  );
}
