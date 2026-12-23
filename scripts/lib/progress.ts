/** Reads docs/progress.md. The board page and the automatic check both use this. */

export type FeatureState = "todo" | "doing" | "done";

export interface Feature {
  id: string;
  title: string;
  state: FeatureState;
  /** The `Next:` line of a feature in Doing, or the `Proof:` line of a finished one. */
  detail?: string;
}

export interface Milestone {
  id: string;
  name: string;
  goal: string;
  features: Feature[];
}

export interface Progress {
  milestones: Milestone[];
  /** What is wrong with the file, in words, with line numbers. Empty when it's fine. */
  problems: string[];
}

export function parseProgress(markdown: string): Progress {
  const milestones: Milestone[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  let current: { feature: Feature; ticked: boolean; next?: string; proof?: string; line: number } | undefined;

  const finish = () => {
    if (!current) return;
    const { feature, ticked, next, proof, line } = current;
    current = undefined;
    const at = `line ${line}: ${feature.id}`;
    if (ticked) {
      feature.state = "done";
      feature.detail = proof;
      if (!proof) problems.push(`${at} is ticked but has no "Proof:" line`);
      if (next !== undefined) problems.push(`${at} is ticked but still has a "Next:" line`);
      return;
    }
    if (proof !== undefined) problems.push(`${at} has a "Proof:" line but isn't ticked`);
    if (next === undefined) return;
    feature.state = "doing";
    feature.detail = next;
    if (!next) problems.push(`${at} has an empty "Next:" line`);
  };

  markdown.split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    const heading = /^## (M\d+)\. (.+)$/.exec(text);
    if (heading) {
      finish();
      milestones.push({ id: heading[1]!, name: heading[2]!.trim(), goal: "", features: [] });
      return;
    }
    const milestone = milestones.at(-1);
    if (!milestone || !text.trim()) return;

    if (/^\s*[-*+] \[/.test(text)) {
      finish();
      const item = /^- \[([ x])\] \*\*([A-Z]\d+)\*\* (.+)$/.exec(text);
      if (!item) {
        problems.push(`line ${line}: write a feature as "- [ ] **R1** Title"`);
        return;
      }
      const feature: Feature = { id: item[2]!, title: item[3]!.trim(), state: "todo" };
      if (seen.has(feature.id)) problems.push(`line ${line}: ${feature.id} is on the list twice`);
      seen.add(feature.id);
      milestone.features.push(feature);
      current = { feature, ticked: item[1] === "x", line };
      return;
    }
    const detail = /^ {2}- (Next|Proof):(.*)$/.exec(text);
    if (detail && current) {
      const key = detail[1] === "Next" ? "next" : "proof";
      if (current[key] !== undefined) problems.push(`line ${line}: ${current.feature.id} has two "${detail[1]}:" lines`);
      current[key] = detail[2]!.trim();
      return;
    }
    if (milestone.features.length === 0 && !current) {
      milestone.goal = `${milestone.goal} ${text.trim()}`.trim();
      return;
    }
    problems.push(`line ${line}: only "Next:" and "Proof:" lines can go under a feature, each on one line`);
  });
  finish();
  if (seen.size === 0) problems.push("no features found");
  return { milestones, problems };
}
