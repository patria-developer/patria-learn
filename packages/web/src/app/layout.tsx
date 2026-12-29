import "@patria/platform-kit/styles.css";
import icon from "@patria/platform-kit/icon.svg";
import { ModeHead } from "@patria/platform-kit/mode-head";
import { SiteFooter } from "@patria/platform-kit/parts/site-footer";
import { SkipLink } from "@patria/platform-kit/parts/skip-link";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { signInIsSetUp } from "@/server/auth";
import { currentMember } from "@/server/member";
import { isMentor, mayApply } from "@/server/permissions";
import { settings } from "@/server/settings";
import { whatWentWrong } from "@/server/what-went-wrong";
import { hasCourses } from "@/server/writing";
import { siteLine, siteName } from "@/site";
import { Header, type HeaderProps } from "./header";
import { PageMovement } from "./page-movement";

// Made on each visit, because the image is built without settings.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return {
    title: { default: siteName, template: `%s · ${siteName}` },
    description: siteLine,
    icons: { icon: icon.src },
    // Until the owner opens the site, every page asks search engines to stay out.
    ...(settings().OPEN_TO_SEARCH !== "yes" && { robots: { index: false } }),
  };
}

/** The header, with who is signed in. */
async function SignedHeader() {
  let member: HeaderProps["member"];
  try {
    const found = await currentMember();
    // Only what the header shows goes to the browser. Someone who isn't a mentor any more still finds what they wrote.
    if (found) {
      const { name, image, isAdmin } = found;
      member = { name, image, isAdmin, writes: isMentor(found), hasList: isMentor(found) || (await hasCourses(found)), applies: mayApply(found) };
    }
  } catch (error) {
    // An error in the layout would take every page down, so reading goes on as for a visitor.
    unstable_rethrow(error);
    console.error("The header couldn't tell who is signed in:", whatWentWrong(error));
  }
  return <Header siteName={siteName} member={member} signInReady={signInIsSetUp()} />;
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    // The attribute tells Next to jump to the top of a new page. The kit's smooth scrolling is for links within a page.
    // The script in the head may have put this page in dark before React looks at it.
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <ModeHead />
      <body>
        <SkipLink />
        <SignedHeader />
        <PageMovement>{children}</PageMovement>
        <SiteFooter
          siteName={siteName}
          links={[{ label: "Privacy", href: "/privacy" }]}
        />
      </body>
    </html>
  );
}
