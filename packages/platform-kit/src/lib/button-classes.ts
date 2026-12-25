import { cn } from "#lib/utils";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "link" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

/** A button that can't be pressed, or is sending, goes grey. A submit that only waits for the page's script (`data-early`) keeps its look: it would flicker on every visit. */
const off =
  "[&:disabled:not([data-early])]:border-transparent [&:disabled:not([data-early])]:bg-muted [&:disabled:not([data-early])]:text-muted-foreground aria-disabled:border-transparent aria-disabled:bg-muted aria-disabled:text-muted-foreground forced-colors:[&:disabled:not([data-early])]:text-[GrayText] forced-colors:aria-disabled:text-[GrayText]";
/** One without an edge or a ground has nothing to grey, so it fades. */
const faded = "disabled:opacity-50 aria-disabled:opacity-50";

const variants: Record<ButtonVariant, string> = {
  primary: cn("rounded-leaf bg-primary text-primary-foreground hover:bg-[color-mix(in_srgb,var(--primary)_88%,var(--foreground))]", off),
  secondary: cn("rounded-leaf bg-secondary text-secondary-foreground hover:bg-[color-mix(in_srgb,var(--secondary)_85%,var(--foreground))]", off),
  outline: cn("rounded-leaf border-outline bg-card text-card-foreground hover:bg-muted", off),
  ghost: cn("text-foreground hover:bg-muted", faded),
  link: cn("px-1! text-primary underline underline-offset-4", faded),
  // What removes: red in outline. It is only filled in the dialog that asks, see `filledDanger`.
  destructive: cn("rounded-leaf border-destructive text-destructive hover:bg-destructive-soft", off),
};

/** For the button that removes, in the dialog that asks first. */
export const filledDanger = "border-transparent bg-destructive text-destructive-foreground hover:bg-[color-mix(in_srgb,var(--destructive)_88%,var(--foreground))]";

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 text-meta",
  md: "min-h-10 px-4 text-ui",
  lg: "min-h-11 px-5 text-ui",
};

const squares: Record<ButtonSize, string> = { sm: "w-8", md: "w-10", lg: "w-11" };

export function buttonClasses({
  variant = "outline",
  size = "md",
  square = false,
  block = false,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  square?: boolean;
  block?: boolean;
}) {
  return cn(
    "inline-flex max-w-full items-center justify-center gap-2 rounded-lg border border-transparent py-1 text-center font-semibold leading-tight no-underline transition-[background-color,transform] duration-150 select-none active:translate-y-px pointer-coarse:min-h-11 pointer-coarse:min-w-9",
    "disabled:pointer-events-none aria-disabled:pointer-events-none",
    variants[variant],
    // A square one holds an icon and stays plain.
    square && "rounded-lg",
    sizes[size],
    square && cn("shrink-0 px-0! pointer-coarse:min-w-11", squares[size]),
    block && "w-full",
  );
}
