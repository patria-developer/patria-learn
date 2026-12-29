"use client";

import { GoogleButton } from "@patria/platform-kit/parts/google-button";
import { HeaderSearch } from "@patria/platform-kit/parts/header-search";
import { ModeSwitch } from "@patria/platform-kit/parts/mode-switch";
import { SignInPanel } from "@patria/platform-kit/parts/sign-in-panel";
import { SiteHeader } from "@patria/platform-kit/parts/site-header";
import { Text } from "@patria/platform-kit/parts/text";
import { usePathname, useSearchParams } from "next/navigation";
import { signInPath } from "@/address";
import { cleanSearch } from "@/text";
import { AccountMenu } from "./account-menu";
import { signIn } from "./sign-in/actions";

export type HeaderProps = {
  siteName: string;
  /** Who is signed in, or nothing for a visitor. `writes`: may write courses. `hasList`: has a page "My courses". `applies`: may ask to become a mentor. */
  member?: { name: string; image: string | null; isAdmin: boolean; writes: boolean; hasList: boolean; applies: boolean };
  /** False until the site can sign anyone in. */
  signInReady: boolean;
};

/** The header of every page. In the browser's code, because what it shows depends on the address. */
export function Header({ siteName, member, signInReady }: HeaderProps) {
  const path = usePathname();
  const query = useSearchParams();
  const here = query.size ? `${path}?${query}` : path;

  // On the catalog the box shows what was searched for, and a new search keeps the filters. Not the page number.
  const catalog = path === "/";
  const keep = catalog ? Object.fromEntries([...query].filter(([name]) => name !== "q" && name !== "page")) : undefined;

  const links = [
    { label: "Catalog", href: "/", current: catalog },
    ...(member ? [{ label: "My learning", href: "/my-learning", current: path.startsWith("/my-learning") }] : []),
    ...(member?.hasList ? [{ label: "My courses", href: "/my-courses", current: path.startsWith("/my-courses") }] : []),
    ...(member?.isAdmin ? [{ label: "Admin", href: "/admin", current: path.startsWith("/admin") }] : []),
  ];

  return (
    <SiteHeader
      siteName={siteName}
      links={links}
      // A new box on each page, so what was typed on one doesn't stay for the next.
      search={<HeaderSearch key={path} defaultValue={catalog ? cleanSearch(query.get("q") ?? "") || undefined : undefined} keep={keep} label="Search courses and lessons" />}
      mode={<ModeSwitch />}
      // Both of these pages have their own button for it.
      write={member?.writes && path !== "/my-courses" && path !== "/my-courses/new" ? { label: "Write a course", href: "/my-courses/new" } : undefined}
      actions={
        member ? (
          <AccountMenu {...member} />
        ) : path === "/sign-in" ? (
          <SignInPanel page={signInPath(query.get("next"))} />
        ) : (
          <SignInPanel key={here}>
            {signInReady ? <GoogleButton action={signIn} fields={{ next: here }} block /> : <Text size="sm">Signing in isn't set up yet. Nobody can sign in on this site for now.</Text>}
          </SignInPanel>
        )
      }
    />
  );
}
