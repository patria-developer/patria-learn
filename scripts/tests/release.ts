/**
 * `bun run test:release`: puts deploy/server/release.sh through everything that can go wrong, for real.
 * The cases are in seven groups that run at the same time. `bun run test:release back` runs one, once the versions are made.
 * Each group has its own copy of the setup files, its own containers and database. All of it is thrown away at the end.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildFromFolder, ensureSettings, linux, root, type Stack } from "../lib/stack";

const wanted = process.argv[2];
const port = 4400 + Math.max(0, ["first", "migrations", "checks", "broken", "cutoff", "back", "server"].indexOf(wanted ?? ""));
const stack: Stack = { project: `patria-learn-release-test-${wanted}`, settings: "server.env", address: `127.0.0.1:${port}`, files: ["compose.yml"] };
const folder = join(root, "test-results/release", String(wanted));
const newest = JSON.parse(readFileSync(join(root, "packages/web/drizzle/meta/_journal.json"), "utf8")).entries.at(-1) as { idx: number; when: number };

let failures = 0;
function expect(what: string, ok: boolean, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"} ${what}${ok ? "" : `\n      ${detail.trim().replaceAll("\n", "\n      ")}`}`);
  if (!ok) failures++;
}

/** Runs a command in the folder with the copied setup files. */
const run = (command: string[], options: Parameters<typeof linux>[1] = {}) => linux(command, { cwd: folder, stdio: "pipe", ...options });
const shell = (text: string) => String(run(["bash", "-c", text], { mayFail: true }).stdout).trim();
const project = `PATRIA_PROJECT=${stack.project}`;
/** Where the group "server" has a server's two public ports. */
const https = port + 11;
function release(version: string) {
  const { status, stdout, stderr } = run(["env", project, `PUBLIC_HTTP_PORT=${port + 10}`, `PUBLIC_HTTPS_PORT=${https}`, "./server/release.sh", version], { mayFail: true });
  return { status, text: `${stdout}${stderr}` };
}
const sql = (text: string) => String(run(["docker", "exec", "-i", `${stack.project}-db-1`, "psql", "-U", "patria", "-At", "-v", "ON_ERROR_STOP=1"], { input: text }).stdout).trim();
const columns = () => sql("select string_agg(column_name, ' ' order by ordinal_position) from information_schema.columns where table_name = 'topics'");
const state = (name: string) => shell(`cat state/${stack.project}/${name} 2>/dev/null`);
const backups = () => Number(shell(`ls backups/${stack.project} 2>/dev/null | grep -c dump`));
const database = () => shell(`docker inspect --format '{{.Id}}' ${stack.project}-db-1`);
const down = () => run(["env", "APP_VERSION=0", "SETTINGS_FILE=server.env", "docker", "compose", "--project-name", stack.project, "--env-file", "server.env", "--file", "compose.yml", "down", "--volumes"], { stdio: "ignore" });

/** Changes a setup or settings file for one try, and puts it back after it. */
function changed<T>(file: string, change: (text: string) => string, work: () => T): T {
  const path = join(folder, file);
  const before = readFileSync(path, "utf8");
  const after = change(before);
  if (after === before) throw new Error(`The test didn't change ${file}`);
  writeFileSync(path, after);
  try {
    return work();
  } finally {
    writeFileSync(path, before);
  }
}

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

/** Makes a version out of another one. `migrations` are added after the real ones, dated `after` milliseconds later. One that is there already gets new text. */
function make(version: string, from: string, migrations: { tag: string; after: number; sql: string }[] = [], lines: string[] = [], tag = version) {
  const add = migrations.map(({ tag, after, sql }) => ({ entry: { version: "7", when: newest.when + after, tag, breakpoints: true }, sql }));
  const script = `const fs=require("fs");const p="drizzle/meta/_journal.json";const j=JSON.parse(fs.readFileSync(p));for(const {entry,sql} of ${JSON.stringify(add)}){if(!j.entries.some((e)=>e.tag===entry.tag))j.entries.push({idx:j.entries.length,...entry});fs.writeFileSync("drizzle/"+entry.tag+".sql",sql)}fs.writeFileSync(p,JSON.stringify(j))`;
  const dockerfile = [
    `FROM patria-learn:${from}`,
    "USER root",
    `RUN echo ${Buffer.from(script).toString("base64")} | base64 -d > /tmp/add.cjs && node /tmp/add.cjs && rm /tmp/add.cjs`,
    ...lines,
    `ENV APP_VERSION=${version}`,
    "USER node",
  ].join("\n");
  linux(["docker", "build", "--quiet", "--tag", `patria-learn:${tag}`, "-"], { input: dockerfile, stdio: ["pipe", "ignore", "pipe"] });
}

function removeStack() {
  if (existsSync(join(folder, "server.env"))) down();
  // Windows holds on to a folder for a moment after the last program in it ended. Bun ignores rmSync's own retry option.
  for (let tries = 20; ; tries--) {
    try {
      return rmSync(folder, { recursive: true, force: true });
    } catch (error) {
      if (!tries) throw error;
      Bun.sleepSync(250);
    }
  }
}
const removeImages = () =>
  linux(["sh", "-c", "docker images patria-learn --format '{{.Repository}}:{{.Tag}}' | grep ':9[689]\\.' | xargs -r docker rmi --force >/dev/null"]);

const color = { tag: "9001_color", after: 1_000, sql: 'ALTER TABLE "topics" ADD COLUMN "color" text;' };
const icon = { tag: "9002_icon", after: 2_000, sql: 'ALTER TABLE "topics" ADD COLUMN "icon" text;' };
const broken = { tag: "9003_broken", after: 3_000, sql: 'ALTER TABLE "nope" ADD COLUMN "x" text;' };
const early = { tag: "9004_early", after: 500, sql: 'ALTER TABLE "topics" ADD COLUMN "early" text;' };
const slow = { tag: "9005_slow", after: 4_000, sql: 'ALTER TABLE "topics" ADD COLUMN "slow" text;' };
const crash = [`CMD ["node", "-e", "console.log('crash on purpose'); process.exit(1)"]`];
// The server runs and says it's healthy, but the catalog never gets its data.
const noCatalog = [`RUN grep -rl 'name:"catalog"' packages/web/.next/server | xargs sed -i 's/name:"catalog"/name:"other"/g'`];

function makeVersions() {
  buildFromFolder("99.1.0");
  make("99.2.0", "99.1.0", [color]);
  make("99.3.0", "99.2.0", [icon, broken]);
  make("99.4.0", "99.2.0", [early, icon]);
  make("99.5.0", "99.2.0", [icon], crash);
  make("99.6.0", "99.2.0", [], noCatalog);
  make("99.7.0", "99.2.0", [icon]);
  make("99.8.0", "99.2.0", [{ ...color, sql: 'ALTER TABLE "topics" ADD COLUMN "colour" text;' }]);
  make("99.10.0", "99.2.0", [slow]);
  // The last group gives these to other versions, so it has its own.
  make("98.2.0", "99.2.0");
  make("98.5.0", "99.2.0", [icon], crash);
  make("98.7.0", "99.2.0", [icon]);
  make("98.2.0", "99.2.0", [], noCatalog, "98.2.0-broken");
  // The group "server" removes old images, so it has its own too.
  for (const version of ["96.1.0", "96.2.0", "96.3.0", "96.4.0"]) make(version, "99.2.0");
}

/** Starts a release and stops it with this signal once the new version runs, but before it's checked. */
const cutOff = (version: string, signal: string) =>
  shell(`env ${project} ./server/release.sh ${version} >cut.log 2>&1 & pid=$!
    until [ "$(docker inspect --format '{{.Config.Image}} {{.State.Running}}' ${stack.project}-app-1 2>/dev/null)" = "patria-learn:${version} true" ]; do sleep 0.05; done
    kill -${signal} $pid; wait $pid; sleep 3; cat cut.log`);

/** The version a group starts from. */
function begin(version: string) {
  const { status, text } = release(version);
  if (status !== 0) throw new Error(`The group can't start, because version ${version} didn't go online:\n${text}`);
}

/** The cases, in groups that don't need each other. They run at the same time. */
const groups: Record<string, () => Promise<void>> = {
  async first() {
    let result: ReturnType<typeof release>;
    console.log("\nA first release whose catalog is broken");
    result = release("99.6.0");
    expect("it fails and says there is no earlier version", result.status !== 0 && result.text.includes("no earlier version to go back to, so nothing is online"), result.text);
    expect("nothing is online, and nothing is remembered", (await online()) === "nothing" && !state("current") && !state("switching"), await online());
    down();

    console.log("\nGoing back before anything was released");
    result = release("back");
    expect("it fails and says why", result.status !== 0 && result.text.includes("nothing to go back to"), result.text);

    console.log("\nA version that was never built");
    result = release("99.9.0");
    expect("it fails and says so", result.status !== 0 && result.text.includes("There is no image of version 99.9.0"), result.text);

    console.log("\nA mistake in compose.yml");
    result = changed("compose.yml", (text) => text.replace("  db:\n", "  db:\n  oops\n"), () => release("99.1.0"));
    expect("it names the file", result.status !== 0 && result.text.includes("Docker can't read deploy/compose.yml"), result.text);

    console.log("\nA first release whose database doesn't start");
    result = changed("compose.yml", (text) => text.replace("  db:\n", "  db:\n    command: [postgres, -c, nonsense=1]\n"), () => release("99.1.0"));
    expect("it stops before the migration", result.status !== 0 && result.text.includes("The database or the image storage doesn't start") && !result.text.includes("3. Migrate"), result.text);
    result = release("99.1.0");
    const advice = /release again: (docker rm .*)/.exec(result.text)?.[1];
    expect("with the file fixed, it says how to remove the half-made database", result.status !== 0 && !!advice, result.text);
    shell(advice ?? "true");

    console.log("\nA first release whose image storage doesn't start");
    result = changed("compose.yml", (text) => text.replace(/^ {4}command: .*$/m, "    command: [nonsense]"), () => release("99.1.0"));
    expect("it stops before the migration", result.status !== 0 && result.text.includes("The database or the image storage doesn't start") && !result.text.includes("3. Migrate"), result.text);

    // This also proves that a fixed compose.yml repairs what it broke.
    console.log("\nA first release that works");
    result = release("99.1.0");
    expect("it works", result.status === 0 && result.text.includes("Version 99.1.0 is online."), result.text);
    expect("visitors get 99.1.0", (await online()) === "99.1.0", await online());

    console.log("\nA second release with a new migration");
    const first = database();
    result = release("99.2.0");
    expect("it works", result.status === 0 && result.text.includes("Applied 9001_color"), result.text);
    expect("visitors get 99.2.0", (await online()) === "99.2.0", await online());
    expect("it remembers both versions", state("current") === "99.2.0" && state("previous") === "99.1.0", `${state("current")} ${state("previous")}`);
    expect("there is a backup for each release", backups() >= 2, String(backups()));
    expect("the database wasn't restarted", database() === first);
  },
  async migrations() {
    let result: ReturnType<typeof release>;
    begin("99.2.0");
    const before = columns();

    console.log("\nA migration that fails, after one that works");
    result = release("99.3.0");
    expect("it fails and names the migration", result.status !== 0 && result.text.includes("9003_broken failed"), result.text);
    expect("both migrations are undone", columns() === before, columns());
    expect("it says that 99.2.0 is still online, and it is", result.text.includes("Version 99.2.0 is still online.") && (await online()) === "99.2.0", result.text);

    console.log("\nThe same, while the site was already down");
    run(["docker", "stop", `${stack.project}-app-1`]);
    result = release("99.3.0");
    expect("it doesn't claim that the site is online", result.text.includes("99.2.0 should still be online, but its pages don't work") && !result.text.includes("is still online."), result.text);
    run(["docker", "start", `${stack.project}-app-1`]);

    console.log("\nA migration that is dated too early");
    result = release("99.4.0");
    expect("it fails and names the migration", result.status !== 0 && result.text.includes("Not in the database: 9004_early"), result.text);
    expect("it doesn't switch", !result.text.includes("5. Switch") && (await online()) === "99.2.0", await online());

    console.log("\nA migration that was edited after it ran");
    result = release("99.8.0");
    expect("it fails and says to put it back", result.status !== 0 && result.text.includes("Changed after it ran on this database: 9001_color. Put the file back"), result.text);

    console.log("\nA migration that has to wait for somebody who is using the table");
    shell(`docker exec -d ${stack.project}-db-1 psql -U patria -c "begin; lock table topics in access share mode; select pg_sleep(90)"; sleep 1`);
    const started = Date.now();
    result = release("99.10.0");
    expect("it gives up within a minute, and the site stays online", result.status !== 0 && /lock timeout/.test(result.text) && Date.now() - started < 60_000 && result.text.includes("99.2.0 is still online"), result.text);
    sql("select pg_terminate_backend(pid) from pg_stat_activity where query like '%pg_sleep%' and pid <> pg_backend_pid()");
  },
  async checks() {
    let result: ReturnType<typeof release>;
    let saved: number;
    console.log("\nThe backup is cut short");
    const cut = `  backup:\n    entrypoint: [sh, -c, 'if [ "$$0" = sh ]; then "$$0" "$$@" | head -c 700; else exec "$$0" "$$@"; fi']\n`;
    result = changed("compose.yml", (text) => text.replace("  backup:\n", cut), () => release("99.2.0"));
    expect("it notices and stops", result.status !== 0 && result.text.includes("No backup, no release") && backups() === 0, result.text);

    begin("99.2.0");
    sql("insert into topics (name, position, color) values ('Written by a person', 5, 'blue')");

    console.log("\nA setting is missing");
    saved = backups();
    result = changed("server.env", (text) => text.replace(/^S3_BUCKET=.*\n/m, ""), () => release("99.7.0"));
    expect("it fails before the backup and names the setting and the file", result.status !== 0 && result.text.includes("S3_BUCKET is missing") && result.text.includes("deploy/server.env") && backups() === saved, result.text);

    console.log("\nThe image storage can't be reached");
    result = changed("server.env", (text) => text.replace(/^S3_ENDPOINT=.*$/m, "S3_ENDPOINT=http://storage:9"), () => release("99.7.0"));
    expect("it stops before the switch", result.status !== 0 && result.text.includes("The image storage isn't ready") && !result.text.includes("5. Switch"), result.text);

    console.log("\nThe backup fails");
    saved = backups();
    result = changed("server.env", (text) => text.replace(/^DATABASE_URL=.*$/m, "DATABASE_URL=postgres://patria:wrong@db:5432/patria"), () => release("99.7.0"));
    expect("it stops before the migration", result.status !== 0 && result.text.includes("No backup, no release") && !result.text.includes("3. Migrate"), result.text);
    expect("no half-made backup is left", backups() === saved, String(backups()));
    expect("99.2.0 is still online", (await online()) === "99.2.0", await online());
    shell(`mv state/${stack.project}/current current`);
    result = changed("server.env", (text) => text.replace(/^DATABASE_URL=.*$/m, "DATABASE_URL=postgres://patria:wrong@db:5432/patria"), () => release("99.7.0"));
    expect("also when it lost track of what is online, it never says to delete the database", result.status !== 0 && result.text.includes("password authentication failed") && !result.text.includes("docker volume rm"), result.text);
    shell(`mv current state/${stack.project}/current`);

    console.log("\nA mistake in nginx.conf");
    result = changed("nginx.conf", (text) => `${text}\nnonsense here;\n`, () => release("99.7.0"));
    expect("it stops before anything changes", result.status !== 0 && result.text.includes("The check of deploy/nginx.conf failed") && backups() === saved && (await online()) === "99.2.0", result.text);

    console.log("\nA database container that doesn't start with the new compose.yml");
    result = changed("compose.yml", (text) => text.replace("  db:\n", "  db:\n    command: [postgres, -c, nonsense=1]\n"), () => release("99.7.0"));
    expect("it made the backup first", backups() === saved + 1, result.text);
    expect("it fails and shows why", result.status !== 0 && /unrecognized configuration parameter/.test(result.text) && !result.text.includes("3. Migrate"), result.text);
    expect("the old database is back, and 99.2.0 is online", result.text.includes("Version 99.2.0 is still online.") && (await online()) === "99.2.0", result.text);
    expect("what the person wrote is still there", sql("select color from topics where name = 'Written by a person'") === "blue");

    console.log("\nTwo releases at once");
    const second = run(["sh", "-c", `flock state/${stack.project}/lock env ${project} ./server/release.sh 99.7.0`], { mayFail: true });
    expect("the second one stops at once", second.status !== 0 && String(second.stderr).includes("Another release or a backup is running"), String(second.stderr));

    console.log("\nThe online version again, with a changed nginx.conf");
    result = changed("nginx.conf", (text) => `${text}\n# changed\n`, () => release("99.2.0"));
    expect("it asks for a new number", result.status !== 0 && result.text.includes("Release the change under a new number") && (await online()) === "99.2.0", result.text);

    console.log("\nGoing back by hand to a version that doesn't work any more");
    shell(`cd state/${stack.project} && cp versions/99.2.0 versions/99.6.0 && printf 99.6.0 > previous`);
    result = release("back");
    expect("the version that works stays online", result.status !== 0 && result.text.includes("Version 99.6.0 doesn't work, so version 99.2.0 stays online") && (await online()) === "99.2.0", result.text);
  },
  async broken() {
    let result: ReturnType<typeof release>;
    begin("99.1.0");
    begin("99.2.0");
    sql("insert into topics (name, position, color) values ('Written by a person', 5, 'blue')");

    console.log("\nA version that crashes at the start");
    result = release("99.5.0");
    expect("it fails and shows the log", result.status !== 0 && result.text.includes("crash on purpose"), result.text);
    expect("it goes back to 99.2.0", result.text.includes("version 99.2.0 is online again") && (await online()) === "99.2.0", result.text);
    expect("it warns that the migrations of 99.5.0 already ran", result.text.includes("don't edit this version's migrations"), result.text);
    expect("what the person wrote is still there", sql("select color from topics where name = 'Written by a person'") === "blue");
    expect("it can still go back further", state("previous") === "99.1.0", state("previous"));

    console.log("\nA version that runs, but whose catalog is broken");
    result = release("99.6.0");
    expect("it fails and names the page", result.status !== 0 && result.text.includes("/ opened, but didn't show the catalog page"), result.text);
    expect("it goes back to 99.2.0", (await online()) === "99.2.0", result.text);
  },
  async cutoff() {
    let result: ReturnType<typeof release>;
    begin("99.2.0");
    sql("insert into topics (name, position, color) values ('Written by a person', 5, 'blue')");

    console.log("\nA release that is stopped in the middle of the switch");
    const log = cutOff("99.7.0", "TERM");
    expect("it says how to go on", log.includes("Cut off in the middle of a switch"), log);
    expect("it was cut off", state("switching") === "99.7.0" && state("current") === "99.2.0", `${state("switching")} ${state("current")}`);
    result = release("99.3.0");
    expect("a release that fails after it names the version that really answers", result.text.includes("Version 99.7.0 is still online.") && (await online()) === "99.7.0", result.text);
    const old = `state/${stack.project}/setups/${state("versions/99.2.0")}`;
    shell(`cp -r ${old} ${old}-broken && printf %s-broken "$(cat state/${stack.project}/versions/99.2.0)" > state/${stack.project}/versions/99.2.0`);
    result = changed(`${old}-broken/compose.yml`, (text) => text.replace("  db:\n", "  db:\n    command: [postgres, -c, nonsense=1]\n"), () => release("back"));
    expect("when that version can't start, the newer one stays online", result.status !== 0 && result.text.includes("Version 99.2.0 doesn't work, so version 99.7.0 stays online") && (await online()) === "99.7.0", result.text);
    result = release("back");
    expect("back leads to the last version that was checked", result.status === 0 && (await online()) === "99.2.0" && !state("switching"), result.text);

    console.log("\nA release that is killed in the middle of the switch");
    cutOff("99.7.0", "KILL");
    expect("it was cut off", state("switching") === "99.7.0" && state("current") === "99.2.0", `${state("switching")} ${state("current")}`);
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
  },
  /** What is different on a server: SITE_ADDRESS starts with https://, so there is a certificate and a cleanup. */
  async server() {
    let result: ReturnType<typeof release>;
    const made = run(["bash", "-c", `set -e; mkdir -p certificates try && cd try
      openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 -subj /CN=ca -keyout ca.key -out ../server/cloudflare-origin-pull.pem 2>/dev/null
      openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -subj /CN=cloudflare -keyout cloudflare.key -out cloudflare.csr 2>/dev/null
      openssl x509 -req -in cloudflare.csr -CA ../server/cloudflare-origin-pull.pem -CAkey ca.key -CAcreateserial -days 30 -out cloudflare.pem 2>/dev/null
      for name in learn.test other.test; do openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 -subj /CN=test -addext "subjectAltName=DNS:$name" -keyout $name.key -out $name.pem 2>/dev/null; done`], { mayFail: true });
    if (made.status !== 0) throw new Error(`The certificates weren't made: ${made.stderr}`);
    const use = (certificate: string, key: string) => shell(`cp try/${certificate}.pem certificates/site.pem && cp try/${key}.key certificates/site.key`);
    const image = (version: string) => shell(`docker image inspect patria-learn:${version} >/dev/null 2>&1 && echo there`) === "there";
    writeFileSync(join(folder, "server.env"), readFileSync(join(folder, "server.env"), "utf8").replace(/^SITE_ADDRESS=.*$/m, "SITE_ADDRESS=https://learn.test"));

    console.log("\nCertificates that don't fit");
    for (const [what, certificate, key, says] of [
      ["for another name", "other.test", "other.test", "isn't for learn.test"],
      ["with another key", "learn.test", "other.test", "doesn't belong to"],
      ["that is junk", "learn.test", "learn.test", "isn't a certificate"],
    ] as const) {
      use(certificate, key);
      if (what === "that is junk") shell("echo junk >certificates/site.pem");
      result = release("96.1.0");
      expect(`one ${what} stops it before the backup`, result.status !== 0 && result.text.includes(says) && !result.text.includes("2. Back up"), result.text);
    }

    console.log("\nA server's release");
    use("learn.test", "learn.test");
    begin("96.1.0");
    const visit = () => shell(`curl -sk --max-time 10 --resolve learn.test:${https}:127.0.0.1 --cert try/cloudflare.pem --key try/cloudflare.key https://learn.test:${https}/api/health`);
    expect("a visit with the certificate of the one in front gets the site", visit().includes('"version":"96.1.0"'), visit());
    const bare = shell(`echo | openssl s_client -connect 127.0.0.1:${https} -noservername 2>&1`);
    expect("its bare address shows no certificate", !bare.includes("BEGIN CERTIFICATE"), bare);

    console.log("\nOld images, also after going back");
    begin("96.2.0");
    begin("96.3.0");
    expect("the one before the last stays, the older one goes", image("96.2.0") && !image("96.1.0"));
    result = release("back");
    expect("back works", result.status === 0 && (await online()) === "96.2.0", result.text);
    begin("96.4.0");
    expect("the one that was taken back goes, and the one before stays", image("96.2.0") && !image("96.3.0"));
  },
  async back() {
    let result: ReturnType<typeof release>;
    begin("98.2.0");

    console.log("\nA release with a changed nginx.conf");
    const header = async () => (await fetch(`http://${stack.address}/api/health`)).headers.get("x-try");
    const same = database();
    result = changed("nginx.conf", (text) => text.replace("server_tokens off;", "server_tokens off;\nadd_header X-Try yes always;"), () => release("98.7.0"));
    expect("visitors get the change", result.status === 0 && (await header()) === "yes", result.text);
    result = release("back");
    expect("going back takes the change back too", result.status === 0 && (await online()) === "98.2.0" && (await header()) === null, result.text);
    expect("the database wasn't restarted for it", database() === same);

    console.log("\nThe online version again, but now it's broken");
    release("98.7.0");
    run(["docker", "tag", "patria-learn:98.2.0", "patria-learn:98.2.0-kept"]);
    run(["docker", "rmi", "patria-learn:98.2.0"]);
    result = release("98.7.0");
    expect("without the image of the version before it, it doesn't start", result.status !== 0 && result.text.includes("The image of version 98.2.0 is gone") && (await online()) === "98.7.0", result.text);
    run(["docker", "tag", "patria-learn:98.2.0-kept", "patria-learn:98.2.0"]);
    run(["docker", "tag", "patria-learn:98.5.0", "patria-learn:98.7.0"]);
    result = release("98.7.0");
    expect("it goes back to the version before it", result.status !== 0 && result.text.includes("version 98.2.0 is online again") && (await online()) === "98.2.0", result.text);
    result = release("back");
    expect("back doesn't pretend to go anywhere after that", result.status !== 0 && result.text.includes("nothing to go back to"), result.text);

    console.log("\nGoing back fails too");
    run(["docker", "tag", "patria-learn:98.2.0-broken", "patria-learn:98.2.0"]);
    result = release("98.5.0");
    expect("it says plainly that the site is down", result.status !== 0 && result.text.includes("98.2.0 doesn't work either, so the site is down"), result.text);
  },
};

/** Runs this script once more for each group, and shows what each one said. */
async function all() {
  console.log("Making the versions to try...");
  removeImages();
  makeVersions();
  const results = await Promise.all(
    Object.keys(groups).map(async (name) => {
      const start = Date.now();
      const child = Bun.spawn(["bun", import.meta.path, name], { stdout: "pipe", stderr: "pipe" });
      const [text, errors, status] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
      console.log(`\n--- ${name}, ${Math.round((Date.now() - start) / 1000)} seconds ---\n${text}${errors}`);
      return status;
    }),
  );
  removeImages();
  const bad = results.filter((status) => status !== 0).length;
  console.log(bad ? `\n${bad} of ${results.length} groups failed.` : "Everything went as it should.");
  return bad;
}

async function one(group: () => Promise<void>) {
  removeStack();
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(folder, "server"));
  for (const file of ["compose.yml", "nginx.conf", "server/release.sh", "server/compose.server.yml", "server/nginx.server.conf", "server/cloudflare-origin-pull.pem"]) copyFileSync(join(root, "deploy", file), join(folder, file));
  ensureSettings(stack, folder);
  try {
    await group();
  } catch (error) {
    failures++;
    console.log(`  ✗ ${error instanceof Error ? error.message : error}`);
  } finally {
    removeStack();
  }
  return failures;
}

const group = groups[wanted ?? ""];
if (wanted && !group) throw new Error(`Unknown group "${wanted}". Use one of: ${Object.keys(groups).join(", ")}`);
process.exit((await (group ? one(group) : all())) ? 1 : 0);
