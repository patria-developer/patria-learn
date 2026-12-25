"use client";

import { AlertDialog as Base } from "@base-ui/react/alert-dialog";
import { useState } from "react";
import { buttonClasses } from "#lib/button-classes";
import { backdropClasses, dialogClasses } from "#lib/dialog-classes";
import { Icon } from "#lib/icons";
import { usePortalContainer } from "#lib/mode";
import { Button } from "#parts/button";
import type { DialogTrigger } from "#parts/dialog";

export type ConfirmDialogProps = {
  /** The button that opens it. Leave out when `open` is controlled, such as from a menu item. */
  trigger?: DialogTrigger;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The question, naming the thing: "Delete this course?" */
  title: string;
  /** What happens, and whether it can be undone. */
  description: string;
  /** The verb: "Delete", "Unpublish". */
  confirmLabel: string;
  /** What that button says while `onConfirm` runs: "Deleting". */
  busyLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  /** The dialog stays open, its button sending, until this finishes, and says so if it throws. */
  onConfirm?: () => void | Promise<void>;
  errorMessage?: string;
};

export function ConfirmDialog({ trigger, open, onOpenChange, title, description, confirmLabel, busyLabel, cancelLabel = "Cancel", tone = "default", onConfirm, errorMessage = "That didn't work. Check your connection and try again." }: ConfirmDialogProps) {
  const container = usePortalContainer();
  const [ownOpen, setOwnOpen] = useState(false);
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm?.();
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Base.Root
      open={open ?? ownOpen}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
      // However it was closed, the next opening starts without the old error.
      onOpenChangeComplete={(next) => {
        if (!next) setFailed(false);
      }}
    >
      {trigger && (
        <Base.Trigger className={buttonClasses({ variant: trigger.variant, size: trigger.size })}>
          {trigger.icon && <Icon name={trigger.icon} />}
          {trigger.label}
        </Base.Trigger>
      )}
      <Base.Portal container={container}>
        <Base.Backdrop className={backdropClasses} />
        <Base.Popup className={dialogClasses}>
          <Base.Title className="text-card-title font-extrabold">{title}</Base.Title>
          <Base.Description className="mt-2 text-ui text-muted-foreground">{description}</Base.Description>
          {failed && (
            <p role="alert" className="mt-3 text-meta font-semibold text-destructive">
              {errorMessage}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Base.Close className={buttonClasses({ variant: "outline" })}>{cancelLabel}</Base.Close>
            <Button variant={tone === "danger" ? "destructive" : "primary"} filled={tone === "danger"} loading={busy} busyLabel={busyLabel} onClick={confirm}>
              {confirmLabel}
            </Button>
          </div>
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  );
}
