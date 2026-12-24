"use client";

import "@patria/platform-kit/styles.css";
import { showRememberedMode } from "@patria/platform-kit/page-mode";
import { useLayoutEffect } from "react";
import PageError from "./error";

/** Replaces the whole page when even the header and footer can't load. */
export default function GlobalError({ retry }: { retry: () => void }) {
  useLayoutEffect(showRememberedMode, []);
  return (
    <html lang="en">
      <body>
        <PageError retry={retry} />
      </body>
    </html>
  );
}
