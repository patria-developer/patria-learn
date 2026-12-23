/**
 * `bun run test:release`: puts deploy/release.sh through everything that can go wrong, for real.
 * It has its own containers, database and versions (99.x), and throws them away at the end. Takes several minutes.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildFromFolder, compose, ensureSettings, linux, root, type Stack } from "./lib/stack";

const stack: Stack = { project: "patria-learn-release-test", settings: "release-test.env", address: "127.0.0.1:4400", files: ["compose.yml"] };
const settingsFile = join(root, "deploy", stack.settings);
const image = (version: string) => `patria-learn:99.${version}`;
const newest = JSON.parse(readFileSync(join(root, "packages/web/drizzle/meta/_journal.json"), "utf8")).entries.at(-1) as { idx: number; when: number };

let failures = 0;
function expect(what: string, ok: boolean, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"} ${what}${ok ? "" : `\n      ${detail.trim().replaceAll("\n", "\n      ")}`}`);
  if (!ok) failures++;
}

const environment = [`PATRIA_PROJECT=${stack.project}`, `PATRIA_SETTINGS=${stack.settings}`];
function release(version: string) {
  const { status, stdout, stderr } = linux(["env", ...environment, "./release.sh", version], { stdio: "pipe", mayFail: true });
  return { status, text: `${stdout}${stderr}` };
}
const sql = (text: string) =>
  String(linux(["docker", "exec", "-i", `${stack.project}-db-1`, "psql", "-U", "patria", "-At", "-v", "ON_ERROR_STOP=1"], { stdio: "pipe", input: text }).stdout).trim();
const columns = () => sql("select string_agg(column_name, ' ' order by ordinal_position) from information_schema.columns where table_name = 'topics'");
const state = (name: string) => String(linux(["sh", "-c", `cat state/${stack.project}/${name} 2>/dev/null || true`], { stdio: "pipe" }).stdout);
const backups = () => String(linux(["sh", "-c", `ls backups/${stack.project} 2>/dev/null | grep -c dump || true`], { stdio: "pipe" }).stdout).trim();

/** What a visitor gets, from outside Docker. */
async function online(): Promise<string> {
  try {
    const health = await fetch(`http://${stack.address}/api/health`, { signal: AbortSignal.timeout(8_000) });
    const { version } = (await health.json()) as { version: string };
    const page = await (await fetch(`http://${stack.address}/`, { signal: AbortSignal.timeout(8_000) })).text();
    return page.includes('data-page="catalog"') ? version : `${version}, but the catalog is broken`;
  } catch {
    return "nothing";
  }
}

/** Makes a version out of another one. `migrations` are added after the real ones, dated `after` milliseconds later. */
function make(version: string, from: string, migrations: { tag: string; after: number; sql: string }[] = [], ...lines: string[]) {
  const add = migrations.map(({ tag, after, sql }) => ({ entry: { version: "7", when: newest.when + after, tag, breakpoints: true }, sql }));
  const script = `const fs=require("fs");const p="drizzle/meta/_journal.json";const j=JSON.parse(fs.readFileSync(p));for(const {entry,sql} of ${JSON.stringify(add)}){j.entries.push({idx:j.entries.length,...entry});fs.writeFileSync("drizzle/"+entry.tag+".sql",sql)}fs.writeFileSync(p,JSON.stringify(j))`;
  const dockerfile = [
    `FROM ${from}`,
    "USER root",
    `RUN echo ${Buffer.from(script).toString("base64")} | base64 -d > /tmp/add.cjs && node /tmp/add.cjs && rm /tmp/add.cjs`,
    ...lines,
    `ENV APP_VERSION=99.${version}`,
    "USER node",
  ].join("\n");
  linux(["docker", "build", "--quiet", "--tag", image(version), "-"], { input: dockerfile, stdio: ["pipe", "ignore", "pipe"] });
}

function cleanUp() {
  if (process.argv[2] === "--keep") return;
  compose(stack, "99.1.0", "down", "--volumes");
  linux(["rm", "-rf", `state/${stack.project}`, `backups/${stack.project}`]);
  linux(["sh", "-c", "docker images patria-learn --format '{{.Repository}}:{{.Tag}}' | grep ':99\\.' | xargs -r docker rmi --force >/dev/null"]);
  rmSync(settingsFile, { force: true });
}

const color = { tag: "9001_color", after: 1_000, sql: 'ALTER TABLE "topics" ADD COLUMN "color" text;' };
const icon = { tag: "9002_icon", after: 2_000, sql: 'ALTER TABLE "topics" ADD COLUMN "icon" text;' };
const broken = { tag: "9003_broken", after: 3_000, sql: 'ALTER TABLE "nope" ADD COLUMN "x" text;' };
const early = { tag: "9004_early", after: 500, sql: 'ALTER TABLE "topics" ADD COLUMN "early" text;' };

console.log("Making the versions to try...");
ensureSettings(stack);
cleanUp();
ensureSettings(stack);
buildFromFolder("99.1.0");
make("2.0", image("1.0"), [color]);
make("3.0", image("2.0"), [icon, broken]);
make("4.0", image("2.0"), [early, icon]);
make("5.0", image("2.0"), [icon], 'CMD ["node", "-e", "console.log(\'crash on purpose\'); process.exit(1)"]');
// The server runs and says it's healthy, but the catalog never gets its data.
make("6.0", image("2.0"), [], `RUN grep -rl 'name:"catalog"' packages/web/.next/server | xargs sed -i 's/name:"catalog"/name:"other"/g'`);
make("7.0", image("2.0"), [icon]);

try {
  console.log("\nA first release that doesn't start");
  let result = release("99.5.0");
  expect("it fails", result.status !== 0, result.text);
  expect("it says there is no earlier version", result.text.includes("no earlier version to go back to, so nothing is online"), result.text);
  expect("nothing is online, and nothing is remembered", (await online()) === "nothing" && !state("current") && !state("switching"));
  compose(stack, "99.1.0", "down", "--volumes");

  console.log("\nGoing back before anything was released");
  result = release("back");
  expect("it fails and says why", result.status !== 0 && result.text.includes("nothing to go back to"), result.text);

  console.log("\nA first release that works");
  result = release("99.1.0");
  expect("it works", result.status === 0 && result.text.includes("Version 99.1.0 is online."), result.text);
  expect("visitors get 99.1.0", (await online()) === "99.1.0", await online());

  console.log("\nA second release with a new migration");
  result = release("99.2.0");
  expect("it works", result.status === 0 && result.text.includes("Applied 9001_color"), result.text);
  expect("visitors get 99.2.0", (await online()) === "99.2.0", await online());
  expect("it remembers both versions", state("current") === "99.2.0" && state("previous") === "99.1.0", `${state("current")} ${state("previous")}`);
  expect("there is a backup for each release", Number(backups()) >= 2, backups());

  sql("insert into topics (name, position, color) values ('Written by a person', 5, 'blue')");
  const before = columns();

  console.log("\nA migration that fails, after one that works");
  result = release("99.3.0");
  expect("it fails and names the migration", result.status !== 0 && result.text.includes("9003_broken failed"), result.text);
  expect("both migrations are undone", columns() === before, columns());
  expect("it says that 99.2.0 is still online, and it is", result.text.includes("Version 99.2.0 is still online.") && (await online()) === "99.2.0", result.text);

  console.log("\nA migration that is dated too early");
  result = release("99.4.0");
  expect("it fails and names the migration", result.status !== 0 && result.text.includes("Not in the database: 9004_early"), result.text);
  expect("it doesn't switch", !result.text.includes("5. Switch") && (await online()) === "99.2.0", await online());

  console.log("\nA version that crashes at the start");
  result = release("99.5.0");
  expect("it fails and shows the log", result.status !== 0 && result.text.includes("crash on purpose"), result.text);
  expect("it goes back to 99.2.0", result.text.includes("version 99.2.0 is online again") && (await online()) === "99.2.0", result.text);
  expect("what the person wrote is still there", sql("select color from topics where name = 'Written by a person'") === "blue");
  expect("it can still go back further", state("previous") === "99.1.0", state("previous"));

  console.log("\nA version that runs, but whose catalog is broken");
  result = release("99.6.0");
  expect("it fails and names the page", result.status !== 0 && result.text.includes("/ opened, but didn't show the catalog page"), result.text);
  expect("it goes back to 99.2.0", (await online()) === "99.2.0", result.text);

  console.log("\nA setting is missing");
  const settings = readFileSync(settingsFile, "utf8");
  const saved = backups();
  writeFileSync(settingsFile, settings.replace(/^S3_BUCKET=.*\n/m, ""));
  result = release("99.7.0");
  expect("it fails before the backup and names the setting", result.status !== 0 && result.text.includes("S3_BUCKET is missing") && backups() === saved, result.text);

  console.log("\nThe backup fails");
  writeFileSync(settingsFile, settings.replace(/^DATABASE_URL=.*$/m, "DATABASE_URL=postgres://patria:wrong@db:5432/patria"));
  result = release("99.7.0");
  expect("it stops before the migration", result.status !== 0 && result.text.includes("No backup, no release") && !result.text.includes("3. Migrate"), result.text);
  expect("no half-made backup is left", backups() === saved, backups());
  expect("99.2.0 is still online", (await online()) === "99.2.0", await online());
  writeFileSync(settingsFile, settings);

  console.log("\nTwo releases at once");
  const second = linux(["sh", "-c", `flock state/${stack.project}/lock env ${environment.join(" ")} ./release.sh 99.7.0`], { stdio: "pipe", mayFail: true });
  expect("the second one stops at once", second.status !== 0 && String(second.stderr).includes("Another release is running"), String(second.stderr));

  console.log("\nA release that is killed in the middle of the switch");
  const kill = `env ${environment.join(" ")} ./release.sh 99.7.0 >/dev/null 2>&1 & pid=$!; until [ -f state/${stack.project}/switching ]; do sleep 0.1; done; sleep 1; kill -9 $pid; pkill -9 -f "docker.*${stack.project}" || true`;
  linux(["bash", "-c", kill], { stdio: "ignore", mayFail: true });
  expect("it was cut off", state("switching") === "99.7.0" && state("current") === "99.2.0", `${state("switching")} ${state("current")}`);
  result = release("back");
  expect("back leads to the last version that worked", result.status === 0 && (await online()) === "99.2.0" && !state("switching"), result.text);
  linux(["bash", "-c", kill], { stdio: "ignore", mayFail: true });
  result = release("99.7.0");
  expect("running the release again finishes it", result.status === 0 && (await online()) === "99.7.0", result.text);
  expect("it remembers the right versions", state("current") === "99.7.0" && state("previous") === "99.2.0", `${state("current")} ${state("previous")}`);

  console.log("\nThe same version again");
  result = release("99.7.0");
  expect("it works and forgets nothing", result.status === 0 && state("previous") === "99.2.0", result.text);

  console.log("\nGoing back by hand");
  result = release("back");
  expect("99.2.0 is online, on the newer database", result.status === 0 && (await online()) === "99.2.0" && columns().includes("icon"), result.text);
  expect("what the person wrote is still there", sql("select color from topics where name = 'Written by a person'") === "blue");
  result = release("back");
  expect("a second time says there is nothing earlier", result.status !== 0 && result.text.includes("nothing to go back to") && (await online()) === "99.2.0", result.text);

  console.log("\nGoing back fails too");
  linux(["docker", "tag", image("5.0"), image("2.0")]);
  result = release("99.6.0");
  expect("it says plainly that the site is down", result.status !== 0 && result.text.includes("99.2.0 doesn't work either, so the site is down"), result.text);
} finally {
  cleanUp();
}
console.log(failures ? `\n${failures} expectations failed.` : "\nEverything went as it should.");
process.exit(failures ? 1 : 0);
