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

  const sqlOf = (entry: { tag: string }) => now.sql[entry.tag] ?? "";
  const unreleased = now.entries.filter((entry) => !before.has(entry.tag));
  // Before the first release there is no previous version, so only the transaction rule is left.
  const things = before.size ? newThings(unreleased.map(sqlOf), [...before.keys()].map((tag) => released!.sql[tag]!)) : undefined;
  for (const entry of unreleased) {
    if (released && entry.when <= newestReleased) {
      problems.push(`${entry.tag} is dated before the last released migration, so Drizzle would skip it without a word. Delete it and generate it again`);
    }
    for (const risk of risks(sqlOf(entry), things)) problems.push(`${entry.tag} ${risk}`);
  }
  return [...new Set(problems)];
}

const normal = (text: string) => text.replaceAll("\r\n", "\n");

/** Stands for a "safe because" line in the statement below it. */
const SAFE = "\u0001";

/**
 * The statements of a file, without comments and text values. Everything is matched in one pass, in order,
 * so a "--" inside a text value isn't read as a comment. A quoted name like "default" becomes "_default_",
 * so it isn't read as a keyword.
 */
function read(sql: string) {
  let noReason = false;
  const token = /(--[^\n]*)|\/\*[\s\S]*?\*\/|(?<![\w$])[eE]'(?:\\[\s\S]|''|[^'\\])*'|'(?:[^']|'')*'|"((?:[^"]|"")*)"|(?<![\w$])\$([A-Za-z_]\w*)?\$[\s\S]*?\$\3\$/g;
  const code = sql.replace(token, (found: string, line: string | undefined, quoted: string | undefined, _tag: string | undefined, at: number) => {
    if (quoted !== undefined) return `"_${quoted.replace(/\W/g, (c) => `u${c.charCodeAt(0)}`)}_"`;
    if (found.startsWith("/*")) return " ";
    if (line === undefined) return "''";
    if (line.startsWith("--> statement-breakpoint")) return ";";
    const reason = /^-- safe because:(.*)/i.exec(line)?.[1];
    if (reason === undefined || sql.slice(sql.lastIndexOf("\n", at) + 1, at).trim()) return " ";
    if (/\p{L}{3,}/u.test(reason)) return SAFE;
    noReason = true;
    return " ";
  });
  const statements = code.split(";").map((part) => ({ safe: part.includes(SAFE), text: part.replaceAll(SAFE, " ").replace(/\s+/g, " ").trim() }));
  return { statements, noReason };
}

const name = String.raw`(?:"\w+"|\w+)(?:\.(?:"\w+"|\w+))?`;
const match = (pattern: string, text: string) => new RegExp(pattern, "i").exec(text);
const bare = (full: string) => full.replace(/"_(\w*?)_"/g, "$1").replace(/^public\./i, "").toLowerCase();
/** `ALTER TABLE <table> <changes>` */
const alterTable = (statement: string) => match(String.raw`^ALTER TABLE (?:IF EXISTS )?(?:ONLY )?(${name}) (.*)$`, statement);
/** `ADD [COLUMN] <column> <the rest>`, but not `ADD CONSTRAINT` and the like. */
const addedColumn = (change: string) =>
  match(String.raw`^ADD (?!(?:CONSTRAINT|UNIQUE|CHECK|PRIMARY|FOREIGN|EXCLUDE)\b)(?:COLUMN )?(?:IF NOT EXISTS )?(${name}) (.*)$`, change);
/** Whether the database fills a new column in by itself. */
const hasValue = (rest: string) => /\bDEFAULT\b|\bGENERATED\b|\b(?:small|big)?serial\b/i.test(rest.replace(/\bSET DEFAULT\b/gi, ""));

/** Splits "ADD x numeric(10, 2), DROP y" at the commas that aren't inside brackets. */
function actions(changes: string) {
  const parts = [""];
  let depth = 0;
  for (const char of changes) {
    depth += char === "(" ? 1 : char === ")" ? -1 : 0;
    if (char === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
}

/** The names that a list of migrations creates: tables, indexes, types, named rules and the like. */
function created(files: string[]) {
  const names = new Set<string>();
  const patterns = [
    String.raw`\bCREATE (?:OR REPLACE )?(?:UNLOGGED )?(?:TABLE|TYPE|VIEW|MATERIALIZED VIEW|SEQUENCE|FUNCTION|SCHEMA|EXTENSION) (?:IF NOT EXISTS )?(${name})`,
    String.raw`\bCREATE (?:UNIQUE )?INDEX (?:CONCURRENTLY )?(?:IF NOT EXISTS )?(?!ON\b)(${name})`,
    String.raw`\bADD CONSTRAINT (${name})`,
  ];
  for (const sql of files) {
    for (const { text } of read(sql).statements) {
      for (const pattern of patterns) for (const found of text.matchAll(new RegExp(pattern, "gi"))) names.add(bare(found[1]!));
    }
  }
  return names;
}

/** What the previous version has never seen: new names, and new columns that it leaves empty. */
function newThings(unreleased: string[], released: string[]) {
  const names = created(unreleased);
  for (const old of created(released)) names.delete(old);
  const columns = new Set<string>();
  const filled: string[] = [];
  for (const sql of unreleased) {
    for (const { text } of read(sql).statements) {
      const table = alterTable(text);
      if (!table) continue;
      for (const change of actions(table[2]!)) {
        const added = addedColumn(change);
        if (added && !/\bIF NOT EXISTS\b|\bNOT NULL\b|\bPRIMARY KEY\b/i.test(change) && !hasValue(added[2]!)) {
          columns.add(`${bare(table[1]!)}.${bare(added[1]!)}`);
        }
        const later = match(String.raw`^ALTER (?:COLUMN )?(${name}) SET (?:NOT NULL|DEFAULT)\b`, change);
        if (later) filled.push(`${bare(table[1]!)}.${bare(later[1]!)}`);
      }
    }
  }
  for (const column of filled) columns.delete(column);
  return { names, columns };
}

/** A foreign key or check that only looks at columns the previous version leaves empty. */
function onlyNewColumns(change: string, table: string, columns: Set<string>) {
  const isNew = (column: string) => columns.has(`${table}.${bare(column.trim())}`);
  const key = match(String.raw`^ADD (?:CONSTRAINT ${name} )?FOREIGN KEY ?\(([^)]*)\)`, change);
  if (key) return key[1]!.split(",").every(isNew);
  const check = match(String.raw`^ADD (?:CONSTRAINT ${name} )?CHECK ?\((.*)\)`, change)?.[1];
  // These can be false for an empty column, so the previous version's rows would be refused.
  if (check === undefined || /\bIS (?!NULL\b)|\bcoalesce\b|\bnum_(?:non)?nulls\b|\bCASE\b/i.test(check)) return false;
  // Every word left over must be a new column, so a column that isn't quoted counts too.
  const words = check
    .replace(new RegExp(String.raw`(?:"\w+"|\w+)\.(?="\w+")`, "g"), "")
    .replace(/::\s*\w+|\b(?!(?:AND|OR|NOT|IN)\b)\w+\s*\(|\b(?:AND|OR|NOT|IN|IS|NULL|LIKE|ILIKE|BETWEEN|ANY|ALL|ARRAY|TRUE|FALSE|\d+)\b/gi, " ")
    .match(/"\w+"|\w+/g);
  return !!words && words.every(isNew);
}

const later = "Removing and renaming wait for a later release, so the previous version still works";
const ownTransaction = "starts or ends its own transaction. Then a failed release can't be undone. Take that line out";

/** Anything the previous version of the site might not survive. Without `things`, everything is new. */
function risks(sql: string, things?: ReturnType<typeof newThings>): string[] {
  const { statements, noReason } = read(sql);
  const own = statements.some(({ text }) => /^(BEGIN|START TRANSACTION|COMMIT|END|ROLLBACK|ABORT|SAVEPOINT)\b/i.test(text));
  const first = own ? [ownTransaction] : [];
  if (!things) return first;
  if (noReason) first.push('says "safe because:" but not why. Write the reason after the colon');
  const found = statements.filter(({ safe }) => !safe).flatMap(({ text }) => statementRisks(text, things));
  return [...first, ...found.map((problem) => `${problem}. If it is safe, put "-- safe because: <reason>" right above that statement`)];
}

function statementRisks(statement: string, { names, columns }: ReturnType<typeof newThings>): string[] {
  const found: string[] = [];
  const isNew = (full: string | undefined) => full !== undefined && names.has(bare(full));
  const first = (pattern: string, text = statement) => match(pattern, text)?.[1];

  const drop = first(String.raw`^DROP (?:TABLE|TYPE|SCHEMA|VIEW|MATERIALIZED VIEW|FUNCTION|SEQUENCE|INDEX|EXTENSION)\b(?: CONCURRENTLY)?(?: IF EXISTS)? (.*)$`);
  if (drop && !actions(drop).every((part) => isNew(first(`^(${name})`, part)))) found.push(`removes something. ${later}`);
  const emptied = first(String.raw`^(?:TRUNCATE(?: TABLE)?|DELETE FROM)(?: ONLY)? (.*)$`);
  if (emptied && !isNew(first(`^(${name})`, emptied))) found.push("deletes rows. Going back doesn't bring them back");

  const inside = /^WITH\b/i.test(statement)
    ? [...statement.matchAll(new RegExp(String.raw`(?<!\b(?:ON|FOR|DO|KEY) )\b(?:DELETE FROM|UPDATE) (?:ONLY )?(${name})`, "gi"))].map((m) => m[1]!)
    : [];
  const merged = first(String.raw`\bMERGE INTO (?:ONLY )?(${name})`);
  if (merged) inside.push(merged);
  if (inside.some((table) => !isNew(table))) {
    found.push("changes or deletes rows inside a WITH or MERGE query. Going back doesn't bring the old rows back");
  }
  if (/^DO\b/i.test(statement)) found.push("runs a block of code that this check can't read. Write the changes as plain statements");
  const ruled = first(String.raw`^CREATE (?:OR REPLACE )?RULE .*? TO (${name})`);
  if (ruled && !isNew(ruled)) found.push("adds a rule that changes what the previous version's queries do");
  const indexed = first(String.raw`^CREATE UNIQUE INDEX .*? ON (?:ONLY )?(${name})`);
  if (indexed && !isNew(indexed)) found.push("adds a unique rule to an existing table. The previous version may break it");

  const other = match(String.raw`^ALTER (?:TYPE|VIEW|MATERIALIZED VIEW|SCHEMA|INDEX|SEQUENCE|FUNCTION) (?:IF EXISTS )?(${name})(.*)$`, statement);
  if (other && !isNew(other[1])) {
    if (/\bRENAME\b/i.test(other[2]!)) found.push(`renames something. ${later}`);
    if (/\bSET SCHEMA\b/i.test(other[2]!)) found.push(`moves something to another schema. ${later}`);
  }

  const table = alterTable(statement);
  if (!table || isNew(table[1])) return found;
  for (const change of actions(table[2]!)) {
    if (/^RENAME\b/i.test(change)) found.push(`renames something. ${later}`);
    if (/^SET SCHEMA\b/i.test(change)) found.push(`moves something to another schema. ${later}`);
    if (/^DROP CONSTRAINT\b/i.test(change)) {
      if (!isNew(first(String.raw`^DROP CONSTRAINT (?:IF EXISTS )?(${name})`, change))) {
        found.push("removes a rule from an existing table. The previous version may rely on it");
      }
    } else if (/^DROP\b/i.test(change)) found.push(`removes a column. ${later}`);
    if (/^ALTER .*\bDROP (?:DEFAULT|IDENTITY|EXPRESSION)\b/i.test(change)) {
      found.push("stops the database from filling a column in. The previous version may leave it empty");
    }
    if (/^ALTER (?:COLUMN )?\S+ (?:SET DATA )?TYPE\b/i.test(change)) found.push("changes the type of a column. The previous version may not understand it");
    if (/\bSET NOT NULL\b/i.test(change)) found.push("makes a column required. The previous version may leave it empty");
    const added = addedColumn(change);
    if (added) {
      if (/\bNOT NULL\b/i.test(added[2]!) && !hasValue(added[2]!)) found.push("adds a required column without a default. The previous version can't fill it in");
      if (/\bUNIQUE\b|\bPRIMARY KEY\b/i.test(added[2]!)) found.push("adds a unique rule to an existing table. The previous version may break it");
    } else if (/^ADD\b/i.test(change) && !onlyNewColumns(change, bare(table[1]!), columns)) {
      found.push("adds a rule to an existing table. The previous version may break it");
    }
  }
  return found;
}
