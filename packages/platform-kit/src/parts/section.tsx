import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export type SectionProps = {
  title?: string;
  description?: string;
  /** A button or link level with the title. */
  action?: ReactNode;
  /** For jump links. */
  id?: string;
  children: ReactNode;
};

export function Section({ title, description, action, id, children }: SectionProps) {
  return (
    <section id={id} className="flex min-w-0 flex-col gap-4">
      {title && (
        <div className={cn("flex flex-wrap justify-between gap-3", description ? "items-end" : "items-center")}>
          <div className="min-w-0 max-w-[62ch]">
            <h2 className="text-2xl">{title}</h2>
            {description && <p className="mt-1 text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
