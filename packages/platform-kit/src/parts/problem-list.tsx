"use client";

export type ProblemListProps = {
  title: string;
  items: { text: string; /** Where it is put right. Pressing the line moves there. */ find: () => HTMLElement | null | undefined }[];
};

function go(target: HTMLElement | null | undefined) {
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

/** What still has to be done before something can happen. Each line leads to the field that does it. */
export function ProblemList({ title, items }: ProblemListProps) {
  return (
    // Takes the focus when it is shown, so that a screen reader reads it out.
    <div data-problems="" tabIndex={-1} className="min-w-0 rounded-leaf bg-destructive-soft px-4 py-3 text-destructive">
      <h2 className="text-ui font-extrabold">{title}</h2>
      <ul className="mt-1 flex flex-col items-start gap-1">
        {items.map((item) => (
          <li key={item.text}>
            <button type="button" onClick={() => go(item.find())} className="rounded-sm py-0.5 text-left text-ui font-semibold underline underline-offset-4 pointer-coarse:min-h-11">
              {item.text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
