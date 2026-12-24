import { useId, type ReactNode } from "react";

export type CardProps = {
  title?: string;
  description?: string;
  /** Heading level of the title. */
  level?: 2 | 3 | 4;
  /** Buttons at the bottom right. */
  actions?: ReactNode;
  children?: ReactNode;
};

export function Card({ title, description, level = 3, actions, children }: CardProps) {
  const id = useId();
  const Title = `h${level}` as const;
  return (
    <div role={title ? "group" : undefined} aria-labelledby={title ? id : undefined} className="flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-5 text-card-foreground shadow-card">
      {title && (
        <div>
          <Title id={id} className="text-[1.1875rem]">{title}</Title>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      )}
      {children}
      {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}
