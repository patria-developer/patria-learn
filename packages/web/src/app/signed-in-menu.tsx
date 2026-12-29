"use client";

import { ConfirmDialog } from "@patria/platform-kit/parts/confirm-dialog";
import { Menu } from "@patria/platform-kit/parts/menu";
import { Toaster, useToast } from "@patria/platform-kit/parts/toast";
import { useState } from "react";
import { signedOut, signingOut } from "../sign-out";
import type { HeaderProps } from "./header";
import { signOut } from "./sign-in/actions";

export type Props = NonNullable<HeaderProps["member"]>;

export function SignedInMenu(props: Props) {
  return (
    <Toaster>
      <Account {...props} />
    </Toaster>
  );
}

function Account({ name, image, isAdmin, writes, hasList, applies }: Props) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);

  async function leave() {
    try {
      await signOut();
    } catch {
      toast({ title: "You're still signed in", description: "Signing out didn't work. Try again.", tone: "error" });
      return;
    }
    dispatchEvent(new CustomEvent(signedOut));
    // Text that wasn't saved yet is kept in this tab. It isn't for the next person.
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith("patria:"))
      .forEach((key) => sessionStorage.removeItem(key));
    // A new page, so nothing of this member is left to go Back to.
    window.location.assign("/");
  }

  /** `asked`: they already said that changes may be thrown away. */
  function goOn(asked?: boolean) {
    if (!asked && Object.keys(sessionStorage).some((key) => key.startsWith("patria:"))) setAsking(true);
    else void leave();
  }

  /** The page may have to save something or ask first. Then it says when to go on. */
  function ask() {
    if (dispatchEvent(new CustomEvent(signingOut, { cancelable: true, detail: { goOn } }))) goOn();
  }

  return (
    <>
      <Menu
        label={`Account menu for ${name}`}
        size="md"
        trigger="avatar"
        avatar={{ name, src: image ?? undefined }}
        heading={name}
        items={[
          { label: "My learning", href: "/my-learning" },
          ...(hasList ? [{ label: "My courses", href: "/my-courses" }] : []),
          ...(writes ? [{ label: "My mentor page", href: "/my-mentorship/profile" }] : []),
          // The header has no room for its button on a phone.
          ...(writes ? [{ label: "Write a course", href: "/my-courses/new", phoneOnly: true }] : []),
          ...(applies ? [{ label: "Become a mentor", href: "/become-a-mentor" }] : []),
          ...(isAdmin ? [{ label: "Admin", href: "/admin" }] : []),
          { label: "Sign out", onSelect: ask },
        ]}
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Sign out without saving?"
        description="This tab keeps changes that aren't saved. Signing out throws them away."
        confirmLabel="Sign out"
        cancelLabel="Stay here"
        onConfirm={() => void leave()}
      />
    </>
  );
}
