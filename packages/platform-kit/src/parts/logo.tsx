import Link from "#lib/link";
import { cn } from "#lib/utils";

export type LogoProps = {
  /** The site's name. */
  name: string;
  href?: string;
  size?: "sm" | "md" | "lg";
  /** Only the square mark. The name is still read out. */
  markOnly?: boolean;
};

const marks = { sm: "size-7", md: "size-[34px]", lg: "size-12" };
const words = { sm: "text-read", md: "text-read", lg: "text-h2" };

export function Logo({ name, href, size = "sm", markOnly }: LogoProps) {
  const content = (
    <>
      <svg viewBox="0 0 640 640" aria-hidden="true" className={cn("shrink-0 rounded-[22%]", marks[size])}>
        <rect width="640" height="640" fill="var(--brand)" />
        <path d="M198 385V229a90 90 0 0 1 90-90h110a46 46 0 0 1 46 46v114a86 86 0 0 1-86 86z" fill="var(--brand-sky)" />
        <path d="M198 453a44 44 0 0 1 44-44h78v82a40 40 0 0 1-40 40h-42a40 40 0 0 1-40-40z" fill="var(--brand-white)" />
      </svg>
      <span className={cn("-my-[0.1em] min-w-0 truncate py-[0.1em] font-extrabold tracking-[-0.02em] whitespace-nowrap", words[size], markOnly && "sr-only")}>{name}</span>
    </>
  );
  const className = "inline-flex max-w-full min-w-0 items-center gap-2 rounded-md pointer-coarse:min-h-11";
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}
