"use client";

import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signingOut, type SigningOut } from "@/sign-out";

/** `changes`: what the question names is changes that aren't saved, so nobody has to ask about those again. */
export type Lost = { description: string; changes: boolean };
type Props = {
  /** Whether following a link now would lose something, and what to say then. */
  ask: () => boolean;
  description: string;
  /** Saves what it can before someone signs out. Answers what to ask when something would still be lost. */
  beforeSignOut: () => Promise<Lost | undefined>;
};
type Question = { title: string; description: string; confirmLabel: string; go: () => void };

/**
 * Asks before a link leads away from changes that won't save by themselves, and before signing out throws them away. It
 * listens before the links do, so also the ones in the header ask. Closing the tab and reloading are asked about by the
 * browser (`use-saving.ts`), and a click that opens another tab or window leaves this page as it is.
 */
export function LeaveGuard({ ask, description, beforeSignOut }: Props) {
  const router = useRouter();
  const [question, setQuestion] = useState<Question>();
  const [open, setOpen] = useState(false);
  const asked = useRef({ ask, description, beforeSignOut });
  useEffect(() => void (asked.current = { ask, description, beforeSignOut }));

  useEffect(() => {
    const signing = (event: Event) => {
      const { goOn } = (event as SigningOut).detail;
      event.preventDefault();
      void asked.current.beforeSignOut().then((lost) => {
        if (lost === undefined) return goOn();
        setQuestion({ title: "Sign out without saving?", description: lost.description, confirmLabel: "Sign out", go: () => goOn(lost.changes) });
        setOpen(true);
      });
    };
    addEventListener(signingOut, signing);
    return () => removeEventListener(signingOut, signing);
  }, []);

  useEffect(() => {
    const clicked = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      // A link in the text being written is text, not a way out.
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download") || link.closest("[contenteditable]")) return;
      const url = new URL(link.href);
      // Another site: the browser asks by itself, and once is enough.
      if (url.origin !== location.origin) return;
      // A jump within this page loses nothing.
      if (url.pathname === location.pathname && url.search === location.search) return;
      if (!asked.current.ask()) return;
      event.preventDefault();
      event.stopPropagation();
      const to = url.pathname + url.search + url.hash;
      setQuestion({ title: "Leave without saving?", description: asked.current.description, confirmLabel: "Leave", go: () => router.push(to) });
      setOpen(true);
    };
    addEventListener("click", clicked, true);
    return () => removeEventListener("click", clicked, true);
  }, [router]);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={question?.title ?? ""}
      description={question?.description ?? ""}
      confirmLabel={question?.confirmLabel ?? ""}
      cancelLabel="Stay here"
      onConfirm={() => question?.go()}
    />
  );
}
