"use client";

import Link from "#lib/link";
import { LoaderCircle } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "#lib/button-classes";
import { useStarted } from "#lib/early";
import { Icon, type IconName } from "#lib/icons";
import { cn } from "#lib/utils";

export type { ButtonSize, ButtonVariant, IconName };

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Takes the full width of what holds it. */
  block?: boolean;
  icon?: IconName;
  iconEnd?: IconName;
};

export type ButtonProps = Common & {
  children: ReactNode;
  /** "submit" is for a form that the page's script sends. Until that works it's off, or the browser would send the form and load the page anew. */
  type?: "button" | "submit" | "reset";
  /** Shows a spinner and ignores clicks. Keep the label true: "Publishing", not "Published". */
  loading?: boolean;
  disabled?: boolean;
  name?: string;
  value?: string;
  form?: string;
  onClick?: () => void;
};

const block_ = (event: MouseEvent) => event.preventDefault();

export function Button({ children, type = "button", loading, disabled, variant, size, block, icon, iconEnd, name, value, form, onClick }: ButtonProps) {
  const early = !useStarted() && type === "submit";
  return (
    <button
      type={type}
      disabled={disabled || early}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      name={name}
      value={value}
      form={form}
      onClick={loading ? block_ : onClick && (() => onClick())}
      // It would flicker on every visit.
      className={cn(buttonClasses({ variant, size, block }), early && !disabled && "disabled:opacity-100")}
    >
      {loading ? <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" /> : icon && <Icon name={icon} />}
      <span className="min-w-0">{children}</span>
      {iconEnd && <Icon name={iconEnd} />}
    </button>
  );
}

export type IconButtonProps = {
  /** What it does. Read out by screen readers and shown on hover. */
  label: string;
  icon: IconName;
  variant?: ButtonVariant;
  size?: ButtonSize;
  onClick?: () => void;
} & (
  | { href?: never; disabled?: boolean }
  // A link can't be turned off.
  | { href: string; disabled?: never }
);

export function IconButton({ label, icon, variant = "ghost", size, disabled, href, onClick }: IconButtonProps) {
  const className = buttonClasses({ variant, size, square: true });
  if (href) {
    return (
      <Link href={href} aria-label={label} title={label} className={className}>
        <Icon name={icon} />
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick && (() => onClick())} className={className}>
      <Icon name={icon} />
    </button>
  );
}

export type ButtonLinkProps = Common & {
  href: string;
  children: ReactNode;
  /** For a page to visit without leaving this one. */
  newTab?: boolean;
};

/** A link that looks like a button: for going somewhere, not for doing something. */
export function ButtonLink({ href, children, variant, size, block, icon, iconEnd, newTab }: ButtonLinkProps) {
  return (
    <Link href={href} target={newTab ? "_blank" : undefined} className={buttonClasses({ variant, size, block })}>
      {icon && <Icon name={icon} />}
      <span className="min-w-0">{children}</span>
      {iconEnd && <Icon name={iconEnd} />}
    </Link>
  );
}
