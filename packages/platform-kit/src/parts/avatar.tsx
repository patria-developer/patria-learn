import { cn } from "#lib/utils";

export type AvatarProps = {
  name: string;
  /** Picture address. Without one, the initials are shown. */
  src?: string;
  /** "xl" is a leaf, for the top of a member's courses. */
  size?: "sm" | "md" | "lg" | "xl";
  /** "white" for a brand shape. */
  tone?: "tint" | "white";
  /** Set when the name is written right next to it, so it isn't read twice. */
  decorative?: boolean;
};

const sizes = { sm: "size-7 text-meta", md: "size-[2.375rem] text-meta", lg: "size-[3.25rem] text-card-title", xl: "size-14 rounded-leaf! text-card-title" };
const tones = { tint: "border-2 border-card bg-accent text-accent-foreground", white: "bg-brand-white text-brand-ink" };

/** "RP" for "Rina Putri (she/her)": what is in brackets isn't the name, and a sign isn't a letter. */
const initials = (name: string) => {
  // A flag is two halves, and one half alone is nothing.
  const letters = (text: string) => text.split(/\s+/).flatMap((word) => /[\p{L}\p{N}]|(?!\p{RI})\p{Emoji_Presentation}/u.exec(word)?.[0] ?? []);
  const outside = letters(name.replace(/[([{（【][^)\]}）】]*[)\]}）】]?/g, " "));
  const all = outside.length ? outside : letters(name);
  // A name can be only signs. Then the first one is better than nothing.
  if (!all.length) return [...name.trim()][0];
  return [all[0], all.length > 1 ? all.at(-1) : ""].join("").toUpperCase();
};

export function Avatar({ name, src, size = "md", tone = "tint", decorative }: AvatarProps) {
  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={cn("inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-extrabold leading-none", sizes[size], tones[tone])}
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
