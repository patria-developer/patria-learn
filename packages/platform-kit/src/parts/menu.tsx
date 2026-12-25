"use client";

import { Menu as Base } from "@base-ui/react/menu";
import Link from "#lib/link";
import { ChevronDown } from "lucide-react";
import { useSyncExternalStore } from "react";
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
  /** Only on a phone, where the header has no room for it. */
  phoneOnly?: boolean;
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

const phone = "(width < 40rem)";
function watchPhone(changed: () => void) {
  const query = matchMedia(phone);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

const danger = "text-destructive data-highlighted:bg-destructive/8 data-highlighted:text-destructive";

export function Menu({ label, items, heading, trigger = "button", icon = "more", avatar, variant, size }: MenuProps) {
  const container = usePortalContainer();
  const square = trigger !== "button";
  // The menu of a person: their name heads it, and it has the leaf.
  const account = trigger === "avatar";
  // Left out, not hidden, so the arrow keys never stop on an item that can't be seen.
  const onPhone = useSyncExternalStore(watchPhone, () => matchMedia(phone).matches, () => false);
  const rows = items.filter((item) => onPhone || !item.phoneOnly).map((item) => {
    const className = cn(itemClasses, account && "px-3 font-semibold", item.tone === "danger" && danger);
    const content = (
      <>
        {item.icon && <Icon name={item.icon} />}
        <span className="min-w-0 flex-1">{item.label}</span>
        {item.hint && <span className="text-meta">{item.hint}</span>}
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
        className={cn(buttonClasses({ variant: variant ?? (square ? "ghost" : "outline"), size, square }), account && "min-h-10 w-10 rounded-full py-0")}
      >
        {trigger === "avatar" && <Avatar name={avatar?.name ?? label} src={avatar?.src} decorative />}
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
          <Base.Popup className={cn(popupClasses, "min-w-[min(12.5rem,calc(100vw-16px))] max-w-[min(21.25rem,calc(100vw-16px))]", account && "min-w-[min(14rem,calc(100vw-16px))] rounded-leaf p-2")}>
            {heading ? (
              <Base.Group>
                <Base.GroupLabel className={account ? "mb-1 border-b px-3 pt-2 pb-2.5 font-extrabold wrap-anywhere" : "px-2 pt-1.5 pb-1 text-meta font-semibold text-muted-foreground"}>
                  <bdi>{heading}</bdi>
                </Base.GroupLabel>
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
