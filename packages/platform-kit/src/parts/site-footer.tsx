import Link from "#lib/link";

export type SiteFooterProps = {
  siteName: string;
  links?: { label: string; href: string }[];
  navLabel?: string;
};

/** One quiet line. The header already has the logo. */
export function SiteFooter({ siteName, links = [], navLabel = "Footer" }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t text-[0.8125rem] text-muted-foreground print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2.5 sm:px-5 pointer-coarse:py-0.5">
        <p className="min-w-0">{siteName}</p>
        {links.length > 0 && (
          <nav aria-label={navLabel} className="max-w-full min-w-0">
            <ul className="flex flex-wrap gap-x-4">
              {links.map((link) => (
                <li key={link.href} className="min-w-0">
                  <Link href={link.href} className="flex items-center rounded-sm underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </footer>
  );
}
