import { buttonClasses } from "#lib/button-classes";
import { cn } from "#lib/utils";

export type SkipLinkProps = { children?: string };

/** The first thing Tab reaches, shown only then. It moves the focus past the header, to the Page. */
export function SkipLink({ children = "Skip to the content" }: SkipLinkProps) {
  return (
    <a href="#content" className={cn(buttonClasses({ variant: "primary" }), "fixed top-2 left-2 z-50 not-focus:sr-only")}>
      {children}
    </a>
  );
}
