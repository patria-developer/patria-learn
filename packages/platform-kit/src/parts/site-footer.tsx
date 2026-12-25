import Link from "#lib/link";

export type SiteFooterProps = {
  siteName: string;
  links?: { label: string; href: string }[];
  navLabel?: string;
};

/** One quiet line at the left. The header already has the logo. */
export function SiteFooter({ siteName, links = [], navLabel = "Footer" }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t text-meta text-muted-foreground print:hidden">
      <div className="flex flex-wrap items-center gap-x-4 px-[clamp(1rem,2.5vw,3rem)] py-4 pointer-coarse:py-0.5">
        <p className="min-w-0">{siteName}</p>
        {links.length > 0 && (
          <nav aria-label={navLabel} className="max-w-full min-w-0">
            <ul className="flex flex-wrap gap-x-4">
              {links.map((link) => (
                <li key={link.href} className="min-w-0">
                  <Link href={link.href} className="flex items-center rounded-sm py-1 underline underline-offset-[3px] hover:text-foreground pointer-coarse:min-h-11">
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
