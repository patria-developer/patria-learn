import type { ReactNode } from "react";

export function Callout({ children }: { children: ReactNode }) {
  return (
    <div dir="auto" className="min-w-0 rounded-leaf bg-accent px-3.5 py-3 text-[15px] text-accent-foreground [&_a]:text-accent-foreground [&_code]:bg-accent-foreground/14 [&_p+p]:mt-2">
      {children}
    </div>
  );
}
