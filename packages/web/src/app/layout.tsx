import "@patria/platform-kit/styles.css";
import icon from "@patria/platform-kit/icon.svg";
import { SiteFooter } from "@patria/platform-kit/parts/site-footer";
import { SiteHeader } from "@patria/platform-kit/parts/site-header";
import { SkipLink } from "@patria/platform-kit/parts/skip-link";
import { themeColors } from "@patria/platform-kit/theme-colors";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { siteName } from "@/site";

export const metadata: Metadata = {
  title: { default: siteName, template: `%s · ${siteName}` },
  description: "Free courses, written by members of Patria Developer. Reading needs no account.",
  icons: { icon: icon.src },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: themeColors.light },
    { media: "(prefers-color-scheme: dark)", color: themeColors.dark },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // The attribute tells Next to jump to the top of a new page. The kit's smooth scrolling is for links within a page.
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SkipLink />
        <SiteHeader siteName={siteName} />
        {children}
        <SiteFooter siteName={siteName} note="Free courses, written by members of Patria Developer." />
      </body>
    </html>
  );
}
