/** The migration rules from docs/decisions/006-releases-only-add.md, as far as a script can see them. */

export interface Migrations {
  /** The entries of meta/_journal.json, in file order. */
  entries: { tag: string; when: number }[];
  /** The text of each .sql file, by name without ".sql". */
  sql: Record<string, string>;
}

export function migrationProblems(now: Migrations, released?: Migrations): string[] {
  const problems: string[] = [];
  const listed = new Set(now.entries.map((entry) => entry.tag));
  for (const tag of Object.keys(now.sql)) {
    if (!listed.has(tag)) problems.push(`${tag}.sql isn't in _journal.json, so it would never run`);
  }

  let last: { tag: string; when: number } | undefined;
  for (const entry of now.entries) {
    if (now.sql[entry.tag] === undefined) problems.push(`${entry.tag} is in _journal.json, but ${entry.tag}.sql is missing`);
    if (last && entry.when <= last.when) {
      problems.push(`${entry.tag} is dated before ${last.tag}, so Drizzle would skip it without a word. Delete it and generate it again`);
    }
    last = entry;
  }

  const before = new Map(released?.entries.map((entry) => [entry.tag, entry]));
  const newestReleased = Math.max(0, ...[...before.values()].map((entry) => entry.when));
  for (const [tag, entry] of before) {
    const same = now.entries.find((other) => other.tag === tag);
    if (!same || now.sql[tag] === undefined) problems.push(`${tag} was released, so it can't be removed. Write a new migration`);
    else if (same.when !== entry.when || normal(now.sql[tag]) !== normal(released!.sql[tag]!)) {
      problems.push(`${tag} was released, so it can't be edited. Write a new migration`);
    }
  }

  for (const entry of now.entries) {
    if (before.has(entry.tag)) continue;
    if (released && entry.when <= newestReleased) {
      problems.push(`${entry.tag} is dated before the last released migration, so Drizzle would skip it without a word. Delete it and generate it again`);
    }
    for (const risk of risks(now.sql[entry.tag] ?? "")) problems.push(`${entry.tag} ${risk}`);
  }
  return [...new Set(problems)];
}

const normal = (text: string) => text.replaceAll("\r\n", "\n");

const name = String.raw`(?:"[^"]+"|\w+)(?:\.(?:"[^"]+"|\w+))?`;
const later = "Removing and renaming wait for a later release, so the previous version still works";

/** Anything the previous version of the site might not survive. */
function risks(sql: string): string[] {
  const found: string[] = [];
  const code = sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--.*$/gm, " ")
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/\s+/g, " ");
  const statements = code.split(";").map((statement) => statement.trim());
  if (statements.some((s) => /^(BEGIN|START TRANSACTION|COMMIT|END|ROLLBACK|SAVEPOINT)\b/i.test(s))) {
    found.push("starts or ends its own transaction. Then a failed release can't be undone");
  }

  const reason = /^\s*-- safe because: *(.*)$/im.exec(sql)?.[1];
  if (reason !== undefined) {
    if (!/\p{L}{3,}/u.test(reason)) found.push('says "safe because:" but not why');
    return found;
  }

  const bare = (table: string) => table.replaceAll('"', "").replace(/^public\./i, "").toLowerCase();
  const created = new Set(
    [...code.matchAll(new RegExp(String.raw`\bCREATE TABLE (?:IF NOT EXISTS )?(${name})`, "gi"))].map((m) => bare(m[1]!)),
  );
  for (const statement of statements) {
    const table = new RegExp(String.raw`^ALTER TABLE (?:IF EXISTS )?(?:ONLY )?(${name}) (.*)$`, "i").exec(statement);
    const target = new RegExp(String.raw`^CREATE UNIQUE INDEX .*? ON (?:ONLY )?(${name})`, "i").exec(statement)?.[1];
    const isNew = created.has(bare(table?.[1] ?? target ?? ""));
    const change = table?.[2] ?? "";
    if (/^DROP (TABLE|TYPE|SCHEMA|VIEW|MATERIALIZED VIEW|FUNCTION|SEQUENCE)\b/i.test(statement)) found.push(`removes something. ${later}`);
    if (/^TRUNCATE\b|^DELETE FROM\b/i.test(statement)) found.push("deletes rows. That can't be undone by going back");
    if (/\bRENAME\b/i.test(change) || /^ALTER (TYPE|VIEW|SCHEMA|INDEX|SEQUENCE)\b.*\bRENAME\b/i.test(statement)) found.push(`renames something. ${later}`);
    if (!table || isNew) {
      if (target && !isNew) found.push("adds a unique rule to an existing table. The previous version may break it");
      continue;
    }
    if (/\bDROP (?!CONSTRAINT\b|NOT NULL\b|DEFAULT\b|IDENTITY\b|EXPRESSION\b)/i.test(change)) found.push(`removes a column. ${later}`);
    if (/\bALTER (?:COLUMN )?\S+ (?:SET DATA )?TYPE\b/i.test(change)) found.push("changes the type of a column. The previous version may not understand it");
    if (/\bSET NOT NULL\b/i.test(change)) found.push("makes a column required. The previous version may leave it empty");
    if (/\bADD (CONSTRAINT|UNIQUE|CHECK|PRIMARY KEY|FOREIGN KEY)\b/i.test(change)) found.push("adds a rule to an existing table. The previous version may break it");
    for (const part of change.split(/,(?![^(]*\))/)) {
      if (/\bADD (?!CONSTRAINT\b|UNIQUE\b|CHECK\b|PRIMARY\b|FOREIGN\b)/i.test(part) && /\bNOT NULL\b/i.test(part) && !/\bDEFAULT\b|\bGENERATED\b/i.test(part)) {
        found.push("adds a required column without a default. The previous version can't fill it in");
      }
    }
  }
  return found.map((problem) => (/transaction/.test(problem) ? problem : `${problem}. If it is safe, start the file with "-- safe because: <reason>"`));
}
