import Link from "#lib/link";
import type { ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { cn } from "#lib/utils";
import { Logo } from "#parts/logo";

export type SiteHeaderProps = {
  siteName: string;
  homeHref?: string;
  links?: { label: string; href: string; current?: boolean }[];
  /** Search, account menu, sign-in: at the right end. */
  actions?: ReactNode;
  navLabel?: string;
};

export function SiteHeader({ siteName, homeHref = "/", links = [], actions, navLabel = "Site" }: SiteHeaderProps) {
  return (
    <header className="border-b bg-card text-card-foreground">
      <div className="mx-auto flex max-w-[73.75rem] flex-wrap items-center gap-x-1 gap-y-2 px-4 py-2.5 sm:gap-x-4 sm:px-6 with-sidebar:max-w-none md:with-sidebar:px-5">
        <Logo name={siteName} href={homeHref} />
        {links.length > 0 && (
          <nav aria-label={navLabel} className="order-last w-full sm:order-none sm:w-auto print:hidden">
            <ul className="flex flex-wrap gap-0.5">
              {links.map((link) => (
                <li key={link.href} className="min-w-0">
                  <Link href={link.href} aria-current={link.current ? "page" : undefined} className={cn(buttonClasses({ variant: "ghost", size: "sm" }), "wrap-anywhere", link.current && "bg-muted forced-colors:underline")}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {/* On a phone the empty edges of the round buttons are the space between them, so all of it fits in one row. */}
        {actions && <div className="-mr-2 ml-auto flex min-w-0 flex-wrap items-center gap-x-0.5 gap-y-2 sm:mr-0 sm:gap-x-2 print:hidden">{actions}</div>}
      </div>
    </header>
  );
}
