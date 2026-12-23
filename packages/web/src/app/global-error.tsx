"use client";

import "@patria/platform-kit/styles.css";
import PageError from "./error";

/** Replaces the whole page when even the header and footer can't load. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <PageError retry={retry} />
      </body>
    </html>
  );
}
