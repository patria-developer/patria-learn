import Link from "#lib/link";
import { Logo } from "#parts/logo";

export type SiteFooterProps = {
  siteName: string;
  /** One line about the site. */
  note?: string;
  links?: { label: string; href: string }[];
  navLabel?: string;
};

export function SiteFooter({ siteName, note, links = [], navLabel = "Footer" }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t text-sm text-muted-foreground print:hidden">
      <div className="mx-auto flex max-w-[73.75rem] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6 with-sidebar:max-w-none md:with-sidebar:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <span className="max-w-full min-w-0 text-foreground">
            <Logo name={siteName} />
          </span>
          {note && <p className="min-w-0">{note}</p>}
        </div>
        {links.length > 0 && (
          <nav aria-label={navLabel} className="max-w-full min-w-0">
            <ul className="flex flex-wrap gap-4">
              {links.map((link) => (
                <li key={link.href} className="min-w-0">
                  <Link href={link.href} className="rounded-sm underline underline-offset-4 hover:text-foreground">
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
