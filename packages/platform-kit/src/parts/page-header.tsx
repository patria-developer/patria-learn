import type { ReactNode } from "react";

export type PageHeaderProps = {
  title: string;
  description?: string;
  /** A Breadcrumb, above the title. */
  above?: ReactNode;
  /** A small line right above the title, such as where in a course this is. */
  eyebrow?: string;
  /** Badges or short facts, under the description. */
  meta?: ReactNode;
  /** The page's main button. */
  action?: ReactNode;
};

export function PageHeader({ title, description, above, eyebrow, meta, action }: PageHeaderProps) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {above}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-[62ch]">
          {eyebrow && <p className="mb-1 text-sm text-muted-foreground">{eyebrow}</p>}
          <h1 className="text-[1.75rem] sm:text-[2rem]">{title}</h1>
          {description && <p className="mt-1.5 text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {meta && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{meta}</div>}
    </div>
  );
}
