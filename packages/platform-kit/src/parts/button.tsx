"use client";

import Link from "#lib/link";
import type { MouseEvent, ReactNode } from "react";
import { buttonClasses, filledDanger, type ButtonSize, type ButtonVariant } from "#lib/button-classes";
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
  /**
   * Give it to every button that sends something, also while false: the button then keeps room for what it says while
   * sending, so it doesn't change width. While true, three dots walk after the words and clicks are ignored. The focus
   * stays on the button.
   */
  loading?: boolean;
  /** What it says while sending: "Publishing", not "Published". Without it, the label stays. */
  busyLabel?: string;
  /** Fills the red of `destructive`. Only for the button in a dialog that asks first. */
  filled?: boolean;
  disabled?: boolean;
  name?: string;
  value?: string;
  form?: string;
  onClick?: () => void;
};

const block_ = (event: MouseEvent) => event.preventDefault();

/** Three dots that walk. They stand still for someone who turned movement off. */
const dots = (
  <span aria-hidden="true" className="walking-dots">
    <i />
    <i />
    <i />
  </span>
);

export function Button({ children, type = "button", loading, busyLabel, filled, disabled, variant, size, block, icon, iconEnd, name, value, form, onClick }: ButtonProps) {
  const early = !useStarted() && type === "submit";
  const label = (
    <>
      {icon && <Icon name={icon} />}
      <span className="min-w-0">{children}</span>
      {iconEnd && <Icon name={iconEnd} />}
    </>
  );
  const busy = busyLabel ?? (typeof children === "string" ? children : undefined);
  return (
    <button
      type={type}
      disabled={disabled || early}
      data-early={(early && !disabled) || undefined}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      name={name}
      value={value}
      form={form}
      onClick={loading ? block_ : onClick && (() => onClick())}
      className={cn(buttonClasses({ variant, size, block }), variant === "ghost" && "rounded-leaf", filled && filledDanger)}
    >
      {loading === undefined ? (
        label
      ) : (
        // Both faces lie in one cell, so the button is as wide as the wider one all along.
        <span className="grid min-w-0 justify-items-center">
          <span className={cn("col-start-1 row-start-1 inline-flex min-w-0 items-center justify-center gap-2", loading && "invisible")}>{label}</span>
          <span className={cn("col-start-1 row-start-1 inline-flex min-w-0 items-center justify-center", !loading && "invisible")}>
            {/* Until it sends, the other words only take up room: drawn by the style sheet, so they aren't text of the page. */}
            {loading ? <span className="min-w-0">{busy ?? children}</span> : <span data-busy={busy} className="min-w-0 before:content-[attr(data-busy)]" />}
            {dots}
          </span>
        </span>
      )}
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
