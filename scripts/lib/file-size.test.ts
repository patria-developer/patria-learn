import { describe, expect, test } from "vitest";
import { fileSizeProblems, isIgnoredForTokenLimit, MAX_BYTES } from "./file-size";

describe("isIgnoredForTokenLimit", () => {
  test.each([
    "bun.lock",
    "bun.lockb",
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "Cargo.lock",
    "sub/custom.lock",
  ])("ignores lockfile %s", (filePath) => {
    expect(isIgnoredForTokenLimit(filePath)).toBe(true);
  });

  test.each([
    "packages/web/drizzle/0001_x.sql",
    "packages/web/drizzle/meta/0001_snapshot.json",
    "packages/web/drizzle/meta/_journal.json",
    "src/api.generated.ts",
    "src/foo.gen.ts",
    "packages/web/next-env.d.ts",
    "dist/out.js",
    "docs/changes.md",
    "public/foo.min.js",
    "tests/__snapshots__/foo.snap",
  ])("ignores generated file %s", (filePath) => {
    expect(isIgnoredForTokenLimit(filePath)).toBe(true);
  });

  test.each(["img.png", "photo.JPG", "font.woff2", "doc.pdf", "icon.svg"])("ignores binary/media file %s", (filePath) => {
    expect(isIgnoredForTokenLimit(filePath)).toBe(true);
  });

  test.each([
    "packages/web/src/app.ts",
    "packages/platform-kit/src/button.tsx",
    "packages/platform-kit/src/theme.css",
    "docs/architecture.md",
    "packages/web/tsconfig.json",
    "packages/web/sample-data.sql",
  ])("checks authored file %s", (filePath) => {
    expect(isIgnoredForTokenLimit(filePath)).toBe(false);
  });
});

describe("fileSizeProblems", () => {
  test("accepts a file at exactly 20,000 bytes (5,000 tokens)", () => {
    expect(fileSizeProblems([{ path: "packages/web/ok.ts", bytes: MAX_BYTES }])).toEqual([]);
  });

  test("rejects a file at 20,001 bytes with token count, byte count, and splitting instructions", () => {
    const problems = fileSizeProblems([{ path: "packages/web/big.ts", bytes: MAX_BYTES + 1 }]);
    expect(problems[0]).toContain("packages/web/big.ts");
    expect(problems[0]).toContain("5,001 tokens");
    expect(problems[0]).toContain("20,001 bytes");
    expect(problems.join("\n")).toContain("How to split oversized files:");
    expect(problems.join("\n")).toContain("Code (.ts/.tsx/.js):");
    expect(problems.join("\n")).toContain("Tests (*.test.ts/*.spec.ts):");
    expect(problems.join("\n")).toContain("Docs/data (.md/.json):");
    expect(problems.join("\n")).toContain("Generated/non-authored files:");
  });

  test("ignores oversized non-authored files", () => {
    expect(
      fileSizeProblems([
        { path: "bun.lock", bytes: 100_000 },
        { path: "packages/web/drizzle/meta/0001_snapshot.json", bytes: 50_000 },
        { path: "docs/changes.md", bytes: 50_000 },
      ]),
    ).toEqual([]);
  });
});
