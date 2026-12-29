import Link from "#lib/link";
import type { ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { cn } from "#lib/utils";
import { Logo } from "#parts/logo";

export type SiteHeaderProps = {
  siteName: string;
  homeHref?: string;
  links?: { label: string; href: string; current?: boolean }[];
  /** The search box. On a narrow screen it is a row of its own, under the rest. */
  search?: ReactNode;
  /** The button for light or dark, first at the right end. */
  mode?: ReactNode;
  /** A button-like link for what a member does most. Not on a phone, where the header has no room: give it to their menu too. */
  write?: { label: string; href: string };
  /** The account menu or "Sign in": last at the right end. */
  actions?: ReactNode;
  navLabel?: string;
};

/* When everything fits on one row. More than two links leave the search box no room before 64rem. */
const fits = {
  few: { row: "@min-[52rem]:flex-nowrap", links: "@max-[52rem]:hidden", search: "@max-[52rem]:order-last @max-[52rem]:basis-full", end: "@min-[52rem]:ml-0" },
  many: { row: "@min-[64rem]:flex-nowrap", links: "@max-[64rem]:hidden", search: "@max-[64rem]:order-last @max-[64rem]:basis-full", end: "@min-[64rem]:ml-0" },
};

/**
 * Up to 52rem wide, or 64rem with more than two links, the header is two rows and has no links: the logo leads home, and
 * a member's pages are in their menu. The width is its own, so a preview shows it too.
 */
export function SiteHeader({ siteName, homeHref = "/", links = [], search, mode, write, actions, navLabel = "Site" }: SiteHeaderProps) {
  const from = links.length > 2 ? fits.many : fits.few;
  return (
    // Above the page, so what opens under it is never behind something on the page.
    <header className="@container relative z-30 bg-card text-card-foreground">
      <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 px-[clamp(1rem,2.5vw,3rem)] py-3", search && from.row)}>
        {/* Only the search box gives way when the row gets tight. */}
        <div className="flex max-w-full shrink-0">
          <Logo name={siteName} href={homeHref} />
        </div>
        {links.length > 0 && (
          <nav aria-label={navLabel} className={cn("shrink-0 print:hidden", from.links)}>
            <ul className="flex">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={link.current ? "page" : undefined}
                    className={cn("flex items-center rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap text-muted-foreground no-underline hover:text-foreground pointer-coarse:min-h-11", link.current && "bg-muted text-foreground forced-colors:underline")}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {search && <div className={cn("ml-auto min-w-0 shrink grow-0 basis-[26rem] print:hidden", from.search)}>{search}</div>}
        {(mode || write || actions) && (
          <div className={cn("ml-auto flex max-w-full shrink-0 items-center gap-1 print:hidden", search && from.end)}>
            {mode}
            {write && (
              <Link href={write.href} className={cn(buttonClasses({}), "whitespace-nowrap max-sm:hidden")}>
                {write.label}
              </Link>
            )}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
