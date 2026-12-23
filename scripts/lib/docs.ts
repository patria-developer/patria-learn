import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Links between the docs that lead nowhere. */
export function linkProblems(files: string[]): string[] {
  return files.flatMap((file) => {
    const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
    return [...text.matchAll(/\]\(([^)\s]+)\)/g)]
      .map((match) => match[1]!.split("#")[0]!)
      .filter((link) => link && !/^[a-z]+:/i.test(link) && !existsSync(join(dirname(file), decodeURIComponent(link))))
      .map((link) => `${file} links to ${link}, which doesn't exist`);
  });
}

export function agentsProblems(text: string): string[] {
  const lines = text.trimEnd().split("\n").length;
  return lines < 150 ? [] : [`AGENTS.md has ${lines} lines. Keep it under 150, and move details into docs/`];
}
