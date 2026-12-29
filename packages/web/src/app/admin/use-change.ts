"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { change } from "../../change";

/** Sends one change. The page is asked for again afterwards, also after a refusal: it may show something old. */
export function useChange() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const send = async (method: "POST" | "PUT" | "DELETE", path: string, input?: unknown) => {
    setSending(true);
    const answer = await change(method, path, input);
    setSending(false);
    startTransition(() => router.refresh());
    return answer;
  };
  return { send, busy: sending || refreshing };
}
