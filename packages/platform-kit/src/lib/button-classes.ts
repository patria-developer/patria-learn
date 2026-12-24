import { cn } from "#lib/utils";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "link" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "rounded-leaf bg-primary text-primary-foreground hover:bg-[color-mix(in_srgb,var(--primary)_88%,var(--foreground))]",
  secondary: "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_srgb,var(--secondary)_85%,var(--foreground))]",
  outline: "border-outline bg-card text-card-foreground hover:bg-muted",
  ghost: "text-foreground hover:bg-muted",
  link: "px-1! text-primary underline underline-offset-4",
  destructive: "bg-destructive text-destructive-foreground hover:bg-[color-mix(in_srgb,var(--destructive)_88%,var(--foreground))]",
};

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 text-[0.8125rem]",
  md: "min-h-9 px-4 text-sm",
  lg: "min-h-[2.625rem] px-[22px] text-[0.9375rem]",
};

const squares: Record<ButtonSize, string> = { sm: "w-8", md: "w-9", lg: "w-[2.625rem]" };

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
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    variants[variant],
    sizes[size],
    square && cn("shrink-0 px-0! pointer-coarse:min-w-11", squares[size]),
    block && "w-full",
  );
}
