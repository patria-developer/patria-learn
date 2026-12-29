import { linkClasses } from "#lib/lesson-classes";

export type ApplicationTextProps = {
  headline: string;
  /** Keeps its lines. */
  bio: string;
  expertise: string;
  /** Another site. `label` is the address, shorter to read. */
  link?: { href: string; label: string };
};

/** What someone wrote when they asked to become a mentor. For themselves, and for the admin who answers. */
export function ApplicationText({ headline, bio, expertise, link }: ApplicationTextProps) {
  const facts = [
    { term: "About", text: bio },
    { term: "Can teach", text: expertise },
  ];
  return (
    <div className="flex max-w-[62ch] min-w-0 flex-col gap-4">
      <p dir="auto" className="text-read font-semibold wrap-anywhere">
        {headline}
      </p>
      <dl className="flex min-w-0 flex-col gap-3">
        {facts.map(({ term, text }) => (
          <div key={term} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-meta text-muted-foreground">{term}</dt>
            <dd dir="auto" className="whitespace-pre-line wrap-anywhere">
              {text}
            </dd>
          </div>
        ))}
        {link && (
          <div className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-meta text-muted-foreground">Work</dt>
            <dd className="wrap-anywhere">
              {/* Anyone can write any address here, so it gets nothing from this site: no window to steer, and no word for search engines. */}
              <a href={link.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={linkClasses}>
                {link.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
