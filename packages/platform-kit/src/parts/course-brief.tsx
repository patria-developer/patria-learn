import { Check } from "lucide-react";
import { useId } from "react";

export type CourseBriefProps = {
  /** What readers will learn, a short line each. */
  outcomes?: string[];
  /** What readers need before they start. */
  prerequisites?: string;
};

/** What a course teaches and what it asks for, above its lessons, so a reader can choose before they start. Without either it is nothing. */
export function CourseBrief({ outcomes = [], prerequisites }: CourseBriefProps) {
  const heading = useId();
  if (!outcomes.length && !prerequisites) return null;
  return (
    <div className="mb-10 flex min-w-0 flex-col gap-8">
      {outcomes.length > 0 && (
        <div className="min-w-0">
          <h2 id={heading} className="mb-4 text-h2">
            What you'll learn
          </h2>
          <ul aria-labelledby={heading} className="grid grid-cols-[repeat(auto-fit,minmax(min(17rem,100%),1fr))] gap-x-12 gap-y-3">
            {outcomes.map((outcome, index) => (
              // The sign stands where the line's language starts.
              <li key={index} dir="auto" className="grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)] gap-2.5 text-read leading-snug break-inside-avoid">
                <Check aria-hidden="true" className="mt-0.5 size-5 text-primary" />
                <span className="min-w-0 wrap-anywhere">{outcome}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {prerequisites && (
        <div className="min-w-0">
          <h2 className="mb-3 text-h2">What you need first</h2>
          <p dir="auto" className="max-w-[62ch] text-read wrap-anywhere">
            {prerequisites}
          </p>
        </div>
      )}
    </div>
  );
}
