import type { ReactNode } from "react";

export type InvitationProps = {
  title: string;
  description: string;
  /** The one thing to do about it. */
  action: ReactNode;
  /** What it will look like once it is done. Decoration: screen readers skip it. */
  aside: ReactNode;
};

/** For a page that has nothing yet and wants the reader to make the first one. */
export function Invitation({ title, description, action, aside }: InvitationProps) {
  return (
    <section className="grid min-w-0 grid-cols-1 items-center gap-x-12 gap-y-8 rounded-leaf-front bg-muted p-6 md:grid-cols-[minmax(0,1fr)_19rem] md:p-10">
      <div className="flex min-w-0 flex-col items-start gap-4">
        <h2 className="text-h2">{title}</h2>
        <p className="max-w-[40rem] text-read">{description}</p>
        {action}
      </div>
      <div aria-hidden="true" inert className="min-w-0">
        {aside}
      </div>
    </section>
  );
}
