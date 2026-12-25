import { cn } from "#lib/utils";

export type GoogleKeepsProps = {
  /** "panel" under the header's "Sign in"; "leaf" is the sky shape of the sign-in page, where the title is a heading. */
  on?: "panel" | "leaf";
};

const kept = [
  ["Your name and picture", "Shown beside the courses you write."],
  ["Your email address", "Only for signing in. It is never shown."],
];

/** What signing in with Google leaves on the site, said next to every button that does it. */
export function GoogleKeeps({ on = "panel" }: GoogleKeepsProps) {
  const leaf = on === "leaf";
  const Title = leaf ? "h2" : "p";
  return (
    <div>
      <Title className={cn("mb-2 text-meta font-semibold tracking-normal", !leaf && "border-t pt-3 text-muted-foreground")}>What the site keeps from Google</Title>
      <ul className={cn("grid", leaf ? "gap-1.5" : "gap-2")}>
        {kept.map(([what, why]) => (
          <li key={what} className={cn("font-semibold", leaf && "py-0.5")}>
            {what}
            <span className={cn("block text-meta font-normal", !leaf && "text-muted-foreground")}>{why}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
