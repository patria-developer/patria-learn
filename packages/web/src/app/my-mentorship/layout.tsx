import type { Metadata } from "next";
import type { ReactNode } from "react";

/** A mentor's own pages aren't for search engines. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function MyMentorshipLayout({ children }: { children: ReactNode }) {
  return children;
}
