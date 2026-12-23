import "@patria/platform-kit/styles.css";
import { SiteFooter, SiteHeader, themeColors } from "@patria/platform-kit";
import icon from "@patria/platform-kit/icon.svg";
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
    <html lang="en">
      <body>
        <SiteHeader siteName={siteName} />
        {children}
        <SiteFooter siteName={siteName} note="Free courses, written by members of Patria Developer." />
      </body>
    </html>
  );
}
