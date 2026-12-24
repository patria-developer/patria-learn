"use client";

import { Menu as Base } from "@base-ui/react/menu";
import Link from "#lib/link";
import { ChevronDown } from "lucide-react";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "#lib/button-classes";
import { itemClasses, popupClasses } from "#lib/control-classes";
import { Icon, type IconName } from "#lib/icons";
import { usePortalContainer } from "#lib/mode";
import { cn } from "#lib/utils";
import { Avatar } from "#parts/avatar";

export type { ButtonSize, ButtonVariant, IconName };

export type MenuItem = {
  label: string;
  /** Short text at the right end, such as a count. */
  hint?: string;
  icon?: IconName;
  href?: string;
  onSelect?: () => void;
  tone?: "danger";
  disabled?: boolean;
  /** Draws a line above this item. */
  separated?: boolean;
};

export type MenuProps = {
  /** The button's text, or its name for screen readers when it shows only an icon or a picture. */
  label: string;
  items: MenuItem[];
  heading?: string;
  trigger?: "button" | "icon" | "avatar";
  icon?: IconName;
  avatar?: { name: string; src?: string };
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const danger = "text-destructive data-highlighted:bg-destructive/8 data-highlighted:text-destructive";

export function Menu({ label, items, heading, trigger = "button", icon = "more", avatar, variant, size }: MenuProps) {
  const container = usePortalContainer();
  const square = trigger !== "button";
  const rows = items.map((item) => {
    const className = cn(itemClasses, item.tone === "danger" && danger);
    const content = (
      <>
        {item.icon && <Icon name={item.icon} />}
        <span className="min-w-0 flex-1">{item.label}</span>
        {item.hint && <span className="text-[0.78125rem]">{item.hint}</span>}
      </>
    );
    return (
      <div key={item.label} role="none">
        {item.separated && <Base.Separator className="-mx-1 my-1 h-px bg-border" />}
        {item.href && !item.disabled ? (
          <Base.LinkItem closeOnClick render={<Link href={item.href} />} className={className}>
            {content}
          </Base.LinkItem>
        ) : (
          <Base.Item disabled={item.disabled} onClick={() => item.onSelect?.()} className={className}>
            {content}
          </Base.Item>
        )}
      </div>
    );
  });
  return (
    <Base.Root>
      <Base.Trigger
        aria-label={square ? label : undefined}
        className={buttonClasses({ variant: variant ?? (square ? "ghost" : "outline"), size, square })}
      >
        {trigger === "avatar" && <Avatar name={avatar?.name ?? label} src={avatar?.src} size="sm" decorative />}
        {trigger === "icon" && <Icon name={icon} />}
        {trigger === "button" && (
          <>
            <span className="min-w-0">{label}</span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
          </>
        )}
      </Base.Trigger>
      {/* Kept in the page when closed, so a link in it can still show that its page is loading. */}
      <Base.Portal container={container} keepMounted>
        <Base.Positioner sideOffset={4} align="end" className="z-50">
          <Base.Popup className={cn(popupClasses, "min-w-[min(12.5rem,calc(100vw-16px))] max-w-[min(21.25rem,calc(100vw-16px))]")}>
            {heading ? (
              <Base.Group>
                <Base.GroupLabel className="px-2 pt-1.5 pb-1 text-[0.78125rem] font-semibold text-muted-foreground">{heading}</Base.GroupLabel>
                {rows}
              </Base.Group>
            ) : (
              rows
            )}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
