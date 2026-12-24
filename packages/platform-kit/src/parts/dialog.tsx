"use client";

import { Dialog as Base } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { buttonClasses, type ButtonSize, type ButtonVariant } from "#lib/button-classes";
import { dialogClasses, backdropClasses } from "#lib/dialog-classes";
import { Icon, type IconName } from "#lib/icons";
import { usePortalContainer } from "#lib/mode";

export type { ButtonSize, ButtonVariant, IconName };

export type DialogTrigger = { label: string; variant?: ButtonVariant; size?: ButtonSize; icon?: IconName };

export type DialogProps = {
  /** The button that opens it. Leave out when `open` is controlled. */
  trigger?: DialogTrigger;
  title: string;
  description?: string;
  children?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** For a dialog with something filled in: a click beside it doesn't close it. Escape and the X still do. */
  keepOnOutsideClick?: boolean;
  /** Where the focus goes after closing, when not back to where it was. Return false after moving it yourself. */
  finalFocus?: () => boolean | HTMLElement | null;
};

export function Dialog({ trigger, title, description, children, open, onOpenChange, keepOnOutsideClick, finalFocus }: DialogProps) {
  const container = usePortalContainer();
  return (
    <Base.Root open={open} onOpenChange={(next) => onOpenChange?.(next)} disablePointerDismissal={keepOnOutsideClick}>
      {trigger && (
        <Base.Trigger className={buttonClasses({ variant: trigger.variant, size: trigger.size })}>
          {trigger.icon && <Icon name={trigger.icon} />}
          {trigger.label}
        </Base.Trigger>
      )}
      <Base.Portal container={container}>
        <Base.Backdrop className={backdropClasses} />
        <Base.Popup className={dialogClasses} finalFocus={finalFocus}>
          <Base.Title className="pr-9 text-[1.3125rem] font-extrabold leading-tight tracking-[-0.025em]">{title}</Base.Title>
          {description && <Base.Description className="mt-1.5 text-[0.9375rem] text-muted-foreground">{description}</Base.Description>}
          {children && <div className="mt-4">{children}</div>}
          <Base.Close aria-label="Close" className={buttonClasses({ variant: "ghost", size: "sm", square: true }) + " absolute top-3 right-3"}>
            <X aria-hidden="true" className="size-4" />
          </Base.Close>
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
