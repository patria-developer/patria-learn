import { useId, type ReactNode } from "react";

export type TypingHelpProps = {
  title?: string;
  /** Each way of writing: the keys, and what they do. */
  items: { keys: string[]; does: string }[];
  /** A last word under the list. */
  children?: ReactNode;
};

/** What can be typed, beside the text it is typed into. */
export function TypingHelp({ title = "What you can type", items, children }: TypingHelpProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2.5 text-meta text-muted-foreground">
      <h2 id={id} className="text-meta font-semibold tracking-normal">
        {title}
      </h2>
      <dl className="flex flex-col gap-2.5">
        {items.map((item) => (
          <div key={item.does} className="flex flex-col gap-1">
            <dt className="flex flex-wrap gap-1">
              {item.keys.map((key) => (
                <kbd key={key} className="min-w-[1.375rem] rounded-sm border px-[5px] py-0.5 text-center font-sans font-semibold whitespace-nowrap text-foreground">
                  {key}
                </kbd>
              ))}
            </dt>
            <dd>{item.does}</dd>
          </div>
        ))}
      </dl>
      {children && <p>{children}</p>}
    </section>
  );
}
