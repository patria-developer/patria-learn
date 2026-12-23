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
  /** "full" lines it up with a SidebarLayout, which runs edge to edge. */
  width?: "contained" | "full";
};

export function SiteHeader({ siteName, homeHref = "/", links = [], actions, navLabel = "Site", width = "contained" }: SiteHeaderProps) {
  return (
    <header className="border-b bg-card text-card-foreground">
      <div className={cn("mx-auto flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5", width === "full" ? "md:px-5" : "max-w-[1180px] sm:px-6")}>
        <Logo name={siteName} href={homeHref} />
        {links.length > 0 && (
          <nav aria-label={navLabel} className="order-last w-full sm:order-none sm:w-auto">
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
        {actions && <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
