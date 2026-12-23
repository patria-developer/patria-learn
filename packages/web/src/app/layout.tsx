import "@patria/platform-kit/styles.css";
import icon from "@patria/platform-kit/icon.svg";
import { ButtonLink } from "@patria/platform-kit/parts/button";
import { SiteFooter } from "@patria/platform-kit/parts/site-footer";
import { SiteHeader } from "@patria/platform-kit/parts/site-header";
import { SkipLink } from "@patria/platform-kit/parts/skip-link";
import { themeColors } from "@patria/platform-kit/theme-colors";
import type { Metadata, Viewport } from "next";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { currentMember } from "@/server/member";
import { settings } from "@/server/settings";
import { whatWentWrong } from "@/server/what-went-wrong";
import { siteName } from "@/site";
import { AccountMenu } from "./account-menu";

// Made on each visit, because the image is built without settings.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return {
    title: { default: siteName, template: `%s · ${siteName}` },
    description: "Free courses, written by members of Patria Developer. Reading needs no account.",
    icons: { icon: icon.src },
    // Until the owner opens the site, every page asks search engines to stay out.
    ...(settings().OPEN_TO_SEARCH !== "yes" && { robots: { index: false } }),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: themeColors.light },
    { media: "(prefers-color-scheme: dark)", color: themeColors.dark },
  ],
};

/** The right end of the header. */
async function Account() {
  let member;
  try {
    member = await currentMember();
  } catch (error) {
    // An error in the layout would take every page down, so reading goes on as for a visitor.
    unstable_rethrow(error);
    console.error("The header couldn't tell who is signed in:", whatWentWrong(error));
  }
  if (!member) {
    return (
      <ButtonLink href="/sign-in" variant="ghost" size="sm">
        Sign in
      </ButtonLink>
    );
  }
  return (
    <>
      <ButtonLink href="/my-courses/new" variant="outline" size="sm">
        Write a course
      </ButtonLink>
      <AccountMenu name={member.name} image={member.image} isAdmin={member.isAdmin} />
    </>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // The attribute tells Next to jump to the top of a new page. The kit's smooth scrolling is for links within a page.
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SkipLink />
        <SiteHeader siteName={siteName} actions={<Account />} />
        {children}
        <SiteFooter
          siteName={siteName}
          note="Free courses, written by members of Patria Developer."
          links={[{ label: "Privacy", href: "/privacy" }]}
        />
      </body>
    </html>
  );
}
