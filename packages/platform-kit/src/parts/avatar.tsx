import { cn } from "#lib/utils";

export type AvatarProps = {
  name: string;
  /** Picture address. Without one, the initials are shown. */
  src?: string;
  size?: "sm" | "md" | "lg";
  /** Set when the name is written right next to it, so it isn't read twice. */
  decorative?: boolean;
};

const sizes = { sm: "size-[1.875rem] text-[0.78125rem]", md: "size-[2.375rem] text-sm", lg: "size-[3.25rem] text-lg" };
const tones = ["bg-primary text-primary-foreground", "bg-accent text-accent-foreground", "bg-secondary text-secondary-foreground"];

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return [words[0], last].map((word) => [...(word ?? "")][0] ?? "").join("").toUpperCase();
};

export function Avatar({ name, src, size = "md", decorative }: AvatarProps) {
  const tone = tones[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % tones.length];
  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={cn("inline-grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-card font-bold leading-none", sizes[size], tone)}
    >
      {src ? (
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        // Drawn by CSS, so the letters never become part of a button's name.
        <span aria-hidden="true" data-initials={initials(name)} className="before:content-[attr(data-initials)]" />
      )}
    </span>
  );
}
