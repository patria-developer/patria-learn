"use client";

import { Toast as Base } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import { usePortalContainer } from "#lib/mode";
import { cn } from "#lib/utils";

export type ToastOptions = {
  title: string;
  description?: string;
  tone?: "default" | "error";
  action?: { label: string; onClick: () => void };
};

const ToastContext = createContext<((options: ToastOptions) => void) | null>(null);

/** Put it once around the site. Messages show bottom right and leave after a few seconds. */
export function Toaster({ children, label = "Notifications" }: { children: ReactNode; label?: string }) {
  const [manager] = useState(() => Base.createToastManager());
  const container = usePortalContainer();
  const [add] = useState(() => ({ title, description, tone = "default", action }: ToastOptions) => {
    const id = manager.add({
      title,
      description,
      type: tone,
      priority: tone === "error" ? "high" : "low",
      actionProps: action && {
        children: action.label,
        onClick: () => {
          manager.close(id);
          action.onClick();
        },
      },
    });
  });
  return (
    <Base.Provider toastManager={manager}>
      <ToastContext value={add}>{children}</ToastContext>
      <Base.Portal container={container}>
        <Base.Viewport aria-label={label} className="fixed right-5 bottom-5 z-50 flex w-[min(22.5rem,calc(100vw-40px))] flex-col-reverse gap-2.5 outline-offset-4">
          <ToastList />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}

function ToastList() {
  const { toasts } = Base.useToastManager();
  return toasts.map((toast) => (
    <Base.Root
      key={toast.id}
      toast={toast}
      swipeDirection="right"
      className="flex items-start gap-3 rounded-lg border bg-popover px-4 py-3.5 text-popover-foreground shadow-pop animate-in fade-in-0 slide-in-from-bottom-2 data-limited:hidden data-ending-style:opacity-0"
    >
      <div className="min-w-0 flex-1">
        <Base.Title className={cn("m-0 text-[0.90625rem] font-bold leading-snug tracking-normal", toast.type === "error" && "text-destructive")} />
        <Base.Description className="m-0 text-[0.84375rem] text-muted-foreground" />
      </div>
      {toast.actionProps && <Base.Action className={buttonClasses({ variant: "outline", size: "sm" })} />}
      <Base.Close aria-label="Dismiss" className={buttonClasses({ variant: "ghost", size: "sm", square: true })}>
        <X aria-hidden="true" className="size-4" />
      </Base.Close>
    </Base.Root>
  ));
}

/** `const toast = useToast(); toast({ title: "Draft saved" })`. Needs a Toaster above it. */
export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error("useToast needs a <Toaster> above it.");
  return toast;
}
