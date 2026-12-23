import type { Metadata } from "next";
import type { ReactNode } from "react";

/** A member's own pages aren't for search engines. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function MyCoursesLayout({ children }: { children: ReactNode }) {
  return children;
}
