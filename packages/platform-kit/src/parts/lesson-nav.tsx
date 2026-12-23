import Link from "#lib/link";
import { buttonClasses, type ButtonVariant } from "#lib/button-classes";
import { Icon } from "#lib/icons";

export type LessonNavProps = {
  previous?: { title: string; href: string };
  next?: { title: string; href: string };
  /** Where "Finish course" goes, on the last lesson. */
  finishHref?: string;
  label?: string;
};

export function LessonNav({ previous, next, finishHref, label = "Previous and next lesson" }: LessonNavProps) {
  const link = (href: string, text: string, variant: ButtonVariant, back?: boolean) => (
    <Link href={href} className={buttonClasses({ variant })}>
      {back && <Icon name="arrow-left" />}
      <span className="line-clamp-2 min-w-0">{text}</span>
      {!back && <Icon name="arrow-right" />}
    </Link>
  );
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3.5">
      {previous ? (
        link(previous.href, `Previous: ${previous.title}`, "outline", true)
      ) : (
        <span aria-disabled="true" className={buttonClasses({})}>
          <Icon name="arrow-left" />
          Previous
        </span>
      )}
      <span className="ml-auto flex max-w-full">
        {next ? link(next.href, `Next: ${next.title}`, "primary") : finishHref && link(finishHref, "Finish course", "primary")}
      </span>
    </nav>
  );
}
