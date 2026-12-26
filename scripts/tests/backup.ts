/**
 * `bun run test:backup`: puts deploy/backup/nightly.sh and deploy/backup/restore.sh through what can go wrong, for real.
 * Three groups, each with a site of its own and a storage "outside" of its own, behind a small
 * proxy that can be told to misbehave and that also plays the alert service. All of it is thrown away at the end.
 * Two groups run at a time. PATRIA_BACKUP_IMAGE=patria-learn:test starts from that image instead of building one.
 *
 *   bun run test:backup                        everything
 *   bun scripts/tests/backup.ts versions        only makes the two versions, which the next two lines need
 *   bun run test:backup outside                one group, once the versions are made
 *   bun run test:backup outside --break cut    with a check broken on purpose (may be repeated): the group has to fail
 */
import { createHash, randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildFromFolder, ensureSettings, linux, root, type Stack } from "../lib/stack";

const argv = process.argv.slice(2);
const broken = argv.flatMap((word, at) => (argv[at - 1] === "--break" ? [word] : []));
const wanted = argv[0]?.startsWith("--") ? undefined : argv[0];
const names = ["roundtrip", "outside", "time", "interrupted"];
const place = Math.max(0, names.indexOf(wanted ?? ""));
const project = `patria-learn-backup-test-${wanted}`;
const far = `${project}-far`;
const stack: Stack = { project, settings: "server.env", address: `127.0.0.1:${4500 + place}`, files: ["compose.yml"] };
const farPort = 4510 + place;
const folder = join(root, "test-results/backup", String(wanted));
const [oldVersion, newVersion] = ["97.1.0", "97.2.0"];
const keys = { site: "", outside: "outside-secret-4f9c2a7e1b" };

/** Checks that are broken on purpose with `--break`: the file, what is there, what is there instead. */
const breaks: Record<string, [string, string, string]> = {
  "lost-here": ["backup/nightly.sh", '[[ ! -s $work/lost ]] || stop "The site', 'true || stop "The site'],
  cut: ["backup/nightly.sh", 'readable "$work/dump" || stop', "true || stop"],
  differs: ["backup/nightly.sh", 'cmp -s "$work/dump" "$work/back" || stop', "true || stop"],
  "lost-there": ["backup/nightly.sh", "[[ ! -s $work/really-lost ]] || stop", "true || stop"],
  "unknown-alert": ["backup/nightly.sh", '[[ $answer != *"not found"* ]] || stop', "true || stop"],
  "alive-on-failure": ["backup/nightly.sh", "    printf 'The night failed", `    compose run --rm --no-deps -T --entrypoint sh rclone -c 'wget -q -O - "$BACKUP_ALIVE_URL"' >/dev/null 2>&1 || true\n    printf 'The night failed`],
  "outside-unchecked": ["backup/nightly.sh", `|| stop "The storage outside can't be used`, `|| true "The storage outside can't be used`],
  "no-lock": ["backup/nightly.sh", "if ! flock --nonblock 9; then", "if false; then"],
  "any-server": ["backup/nightly.sh", "&& -z $adopt ]]; then", "&& -n $adopt ]]; then"],
  "newest-not-kept": ["backup/backup-lib.sh", "keep_dumps=7", "keep_dumps=0"],
  "kept-too-long": ["backup/backup-lib.sh", "keep_days=30", "keep_days=300"],
  "replace-unasked": ["backup/restore.sh", "if [[ -n $data && -z $replace ]]; then", "if false; then"],
  "older-version": ["backup/restore.sh", 'at_least "$chosen" "$need" || stop', "true || stop"],
  "no-deleted": ["backup/restore.sh", `remote lsf --recursive --files-only --format ps --separator ' ' backup:deleted/ >"$work/deleted"`, ': >"$work/deleted"'],
  "not-one-step": ["backup/restore.sh", "--single-transaction \\", "\\"],
  "missing-ignored": ["backup/restore.sh", "if [[ -s $work/missing && -z $partial ]]; then", "if false; then"],
  "no-restart": ["backup/restore.sh", "  if [[ -n $restart ]]; then\n    # Waits", "  if ((status != 0)) && [[ -n $restart ]]; then\n    # Waits"],
  "newer-setup-files": ["backup/restore.sh", '*) cp "$file" . ;;', "*) true ;;"],
  "rows-kept": ["backup/restore.sh", '>>/tmp/restore.sql; done', '>/dev/null; done'],
  "pictures-first": ["backup/nightly.sh", 'begin "1. The database"', 'if query <<<"select id || \' \' || bytes from images" | sort | comm -23 - <(files_in images: | sort) | grep -q .; then stop "The site\'s storage lacks pictures."; fi\nbegin "1. The database"'],
  "lock-let-go": ["backup/restore.sh", "restart=\nLOCK_HELD=yes ", "restart=\nexec 9>&-\n"],
  "leftovers-kept": ["backup/nightly.sh", 'rm -rf "$state"/night.* "$state"/restore.*', 'rm -rf "$state"/night.*'],
  "key-shown": ["backup/backup-lib.sh", 'remote() { compose run --rm --no-deps -T rclone "$@"; }', 'remote() { compose run --rm --no-deps -T -e "SHOWN=$(setting BACKUP_S3_SECRET_ACCESS_KEY)" rclone "$@"; }'],
};

let failures = 0;
function expect(what: string, ok: boolean, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"} ${what}${ok ? "" : `\n      ${detail.trim().slice(-2500).replaceAll("\n", "\n      ")}`}`);
  if (!ok) failures++;
}

/** Under load WSL now and then refuses a new command (Wsl/Service/…). Then nothing ran, so it is tried again. */
function run(command: string[], options: Parameters<typeof linux>[1] = {}) {
  for (let tries = 4; ; tries--) {
    const result = linux(command, { cwd: folder, stdio: "pipe", ...options, mayFail: true });
    const refused = result.status !== 0 && `${result.stdout ?? ""}${result.stderr ?? ""}`.replaceAll("\0", "").includes("Wsl/Service/");
    if (refused && tries > 1) {
      Bun.sleepSync(10_000);
      continue;
    }
    if (result.status !== 0 && !options.mayFail) throw new Error(`${result.stdout ?? ""}${result.stderr ?? ""}\n"${command.join(" ")}" failed (${result.status})`.replaceAll("\0", "").trim());
    return result;
  }
}
const shell = (text: string) => String(run(["bash", "-c", text], { mayFail: true }).stdout).trim();
const environment = `PATRIA_PROJECT=${project} PATRIA_SETTINGS=server.env`;
/** Everything the scripts said in this group, to look for keys in. */
let said = "";
function script(line: string) {
  const { status, stdout, stderr } = run(["bash", "-c", `env ${environment} ${line} 2>&1`], { mayFail: true });
  const text = `${stdout}${stderr}`;
  said += text;
  return { status, text };
}
const took: Record<string, number[]> = {};
function timed(what: "night" | "restore", line: string) {
  const start = Date.now();
  const result = script(line);
  if (result.status === 0) (took[what] ??= []).push((Date.now() - start) / 1000);
  return result;
}
const night = (flags = "") => timed("night", `bash backup/nightly.sh ${flags}`);
const restore = (flags: string) => (flags ? timed("restore", `bash backup/restore.sh ${flags}`) : script("bash backup/restore.sh"));
const release = (version: string) => script(`bash server/release.sh ${version}`);
function must(result: { status: number | null; text: string }) {
  if (result.status !== 0) throw new Error(`The group can't go on:\n${result.text}`);
  return result;
}

const composeArgs = (version: string) => ["env", `APP_VERSION=${version}`, "SETTINGS_FILE=server.env", "docker", "compose", "--progress", "quiet", "--project-name", project, "--env-file", "server.env", "--file", "compose.yml", "--file", "backup/compose.backup.yml"];
function rclone(args: string[], input?: Buffer, flags: string[] = []) {
  return String(run([...composeArgs("0"), "run", "--rm", "--no-deps", "-T", ...flags, "rclone", ...args], { input, stdio: ["pipe", "pipe", "pipe"] }).stdout).trim();
}
/** Every file outside, with its size. */
const outside = () => rclone(["lsf", "--recursive", "--files-only", "--format", "ps", "--separator", " ", "backup:"]).split("\n").filter(Boolean).sort();
const dumps = () => outside().filter((line) => line.startsWith("dumps/")).map((line) => line.slice(6).split(" ")[0]!);
/** The bytes of every picture in the site's storage, read in full. */
const pictureBytes = () => rclone(["md5sum", "--download", "images:"]).split("\n").sort().join("\n");

const sql = (text: string) => String(run(["docker", "exec", "-i", `${project}-db-1`, "psql", "-U", "patria", "-At", "-q", "-v", "ON_ERROR_STOP=1"], { input: text }).stdout).trim();
/** Every row of every table, except the two that a backup leaves empty. */
const allRows = () =>
  sql(`select format('select %L || '' '' || to_jsonb(t)::text from %I.%I t order by 1', schemaname || '.' || tablename, schemaname, tablename)
    from pg_tables where schemaname in ('public', 'drizzle') and tablename not in ('sessions', 'verifications') order by schemaname, tablename \\gexec`);

const farControl = async (path: string) => (await fetch(`http://127.0.0.1:${farPort}${path}`, { signal: AbortSignal.timeout(5_000) })).text();
const misbehave = (how = "") => farControl(`/_mode?${how}`);
const signs = async () => Number(await farControl("/_hits"));
async function siteWorks() {
  try {
    return (await fetch(`http://${stack.address}/api/health`, { signal: AbortSignal.timeout(8_000) })).ok;
  } catch {
    return false;
  }
}

/** A night that has to fail: it says why, sends no sign of life, and the site keeps running. */
async function failedNight(what: string, expected: string, { unchanged = true } = {}) {
  const [before, hits] = [outside(), await signs()];
  await misbehaveAgain();
  const result = night();
  await misbehave();
  expect(`${what}: the night fails and says why`, result.status !== 0 && result.text.includes(expected) && result.text.includes("The night failed"), result.text);
  expect(`${what}: no sign of life, and the site runs`, (await signs()) === hits && (await siteWorks()), `${await signs()} signs, ${hits} before`);
  const after = outside();
  if (unchanged) expect(`${what}: nothing outside was added, moved or deleted`, JSON.stringify(after) === JSON.stringify(before), `${before.join("\n")}\n--- after\n${after.join("\n")}`);
  // What an earlier night left in incoming/ is half a backup, and the next night throws it away.
  else expect(`${what}: nothing outside was lost`, before.every((line) => line.startsWith("incoming/") || after.includes(line)), `${before.join("\n")}\n--- after\n${after.join("\n")}`);
}
/** A night with a picture lost in the site's storage: the database still gets its dump, and nothing else changes. */
async function lostNight(what: string, expected: string) {
  const [before, hits] = [outside(), await signs()];
  const result = night();
  const after = outside();
  const added = after.filter((line) => !before.includes(line));
  expect(`${what}: the night fails and says why`, result.status !== 0 && result.text.includes(expected), result.text);
  expect(`${what}: one more dump outside`, added.length === 1 && added[0]!.startsWith("dumps/"), `added: ${added.join(", ")}\n${result.text}`);
  expect(`${what}: nothing else changed, no sign of life, and the site runs`, before.every((line) => line.startsWith("incoming/") || after.includes(line)) && (await signs()) === hits && (await siteWorks()), `${before.join("\n")}\n--- after\n${after.join("\n")}`);
}
let mode = "";
/** `outside()` above needs a storage that behaves, so a mode is set only right before the night. */
const misbehaveAgain = () => misbehave(mode);
async function withMode<T>(how: string, work: () => Promise<T>) {
  mode = how;
  try {
    return await work();
  } finally {
    mode = "";
    await misbehave();
  }
}

/**
 * Adds a member with a published course that shows these pictures, and puts their files in the storage. With more than
 * one, the last is a file for readers to download: a row with a kind, and without a width.
 */
function addMember(id: string, sizes: number[]) {
  const pictures = sizes.map((size, at) => ({ id: randomBytes(16).toString("hex"), size, about: at && at === sizes.length - 1 ? "0, 0, 'pdf'" : "10, 10, null" }));
  for (const picture of pictures) rclone(["rcat", `images:${picture.id}`], randomBytes(picture.size));
  const body = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `Lesson of ${id}: naïve ✓ 'quoted' "twice" \\ $1` }] }] });
  sql(`insert into members (id, name, email) values ('${id}', 'Member ${id}', '${id}@example.com');
    insert into sessions (id, token, member_id, expires_at) values ('s-${id}', 't-${id}', '${id}', now() + interval '1 day');
    insert into accounts (id, account_id, provider_id, member_id) values ('a-${id}', '${id}', 'google', '${id}');
    insert into verifications (id, identifier, value, expires_at) values ('v-${id}', 'i-${id}', 'x', now() + interval '1 day');
    with course as (insert into courses (title, level, topic_id, author_id, author_name, status, published_at)
      values ('Course of ${id}', 'Beginner', (select min(id) from topics), '${id}', 'Member ${id}', 'published', now()) returning id),
    chapter as (insert into chapters (course_id, title, position) select id, 'One', 1 from course returning id)
    insert into lessons (chapter_id, title, position, body, images) select id, 'First', 1, $json$${body}$json$, array[${pictures.map((one) => `'${one.id}'`).join(",")}]::text[] from chapter;
    ${pictures.map((one) => `insert into images (id, member_id, width, height, kind, bytes) values ('${one.id}', '${id}', ${one.about}, ${one.size});`).join("\n")}`);
  return pictures.map((one) => one.id);
}

/** A new server: both volumes, what the scripts remember and the local dumps are gone. The deploy files and the settings stay. */
function loseServer() {
  run([...composeArgs("0"), "down", "--volumes", "--timeout", "1"]);
  run(["rm", "-rf", "state", "backups"]);
}

const day = (ago: number) => new Date(Date.now() - ago * 24 * 60 * 60 * 1000).toISOString().slice(0, 10).replaceAll("-", "");

const groups: Record<string, () => Promise<void>> = {
  async roundtrip() {
    must(release(oldVersion));
    const ana = addMember("ana", [700, 180_000, 9_500_000]);
    addMember("budi", [2_000, 5_200_000]);
    let result: ReturnType<typeof night>;

    console.log("\nA night with members, courses and pictures, while the process list is watched");
    const watch = "rm -f ps.log ps.stop; SECONDS=0; while [ ! -e ps.stop ] && (( SECONDS < 300 )); do ps -eo args >>ps.log; sleep 0.03; done";
    const watcher = Bun.spawn([...(process.platform === "win32" ? ["wsl", "-e"] : []), "bash", "-c", watch], { cwd: folder, stdout: "ignore", stderr: "ignore" });
    Bun.sleepSync(2_000);
    result = night();
    writeFileSync(join(folder, "ps.stop"), "");
    await watcher.exited;
    expect("it works", result.status === 0 && result.text.includes("The backup is complete."), result.text);
    expect("one sign of life", (await signs()) === 1, String(await signs()));
    let files = outside();
    expect("one dump with its version, the pictures, and nothing left waiting", dumps().length === 1 && dumps()[0]!.endsWith(`-${oldVersion}.dump`) && files.filter((l) => l.startsWith("pictures/")).length === 5 && !files.some((l) => l.startsWith("incoming/")), files.join("\n"));
    const processes = readFileSync(join(folder, "ps.log"), "utf8");
    expect("the process list did show rclone at work", /rclone (sync|lsf|rcat)/.test(processes));
    expect("no key in the process list", !processes.includes(keys.outside) && !processes.includes(keys.site));
    const first = dumps()[0]!;
    const [rowsThen, bytesThen] = [allRows(), pictureBytes()];
    const listed = String(run([...composeArgs("0"), "run", "--rm", "--no-deps", "-T", "--entrypoint", "sh", "rclone", "-c", `rclone cat backup:dumps/${first}`], { stdio: ["pipe", "pipe", "pipe"] }).stdout);
    expect("the dump is a Postgres dump", listed.startsWith("PGDMP"));

    console.log("\nA second night after a picture was removed and another added");
    sql(`update lessons set images = array_remove(images, '${ana[1]}'); delete from images where id = '${ana[1]}';`);
    rclone(["deletefile", `images:${ana[1]}`]);
    addMember("cita", [3_000]);
    must(night());
    files = outside();
    expect("the removed one moved to the folder of today", files.some((l) => l.startsWith(`deleted/${day(0)}/${ana[1]} `)) && !files.some((l) => l.startsWith(`pictures/${ana[1]}`)), files.join("\n"));
    const second = dumps().at(-1)!;
    const [rowsNow, bytesNow] = [allRows(), pictureBytes()];

    console.log("\nBoth volumes are gone: restore latest on a new server");
    loseServer();
    result = restore("latest");
    expect("it works and says which version the backup needs", result.status === 0 && result.text.includes(`needs version ${oldVersion} or newer`) && result.text.includes(`Restored dumps/${second}`), result.text);
    expect("every row is back", allRows() === rowsNow, `${rowsNow}\n--- now\n${allRows()}`);
    expect("every picture is back, byte for byte", pictureBytes() === bytesNow && bytesNow.split("\n").length === 5, `${bytesNow}\n--- now\n${pictureBytes()}`);
    const kinds = sql("select kind || ' ' || count(*) from (select coalesce(kind, 'picture') as kind from images) kinds group by kind order by kind");
    expect("the two files to download among them are files still", kinds === "pdf 2\npicture 3", kinds);
    expect("nobody is signed in", sql("select (select count(*) from sessions) + (select count(*) from verifications)") === "0");
    expect("new rows get new numbers", sql("insert into topics (name, position) values ('After', 99) returning id > (select max(id) from topics where name <> 'After')").startsWith("t"));
    sql("delete from topics where name = 'After'");
    expect("the site works", await siteWorks());
    result = night();
    expect("the next night works on the restored server", result.status === 0, result.text);

    console.log("\nRestore over data that is there");
    result = restore("latest");
    expect("refused, and it says how", result.status !== 0 && result.text.includes("There is data here") && result.text.includes("--replace"), result.text);
    addMember("dodi", [4_000]);
    const rowsBefore = allRows();

    console.log("\nA restore whose database step fails");
    const setups = join(folder, "state", project, "setups");
    const file = join(setups, readdirSync(setups)[0]!, "compose.yml");
    const original = readFileSync(file, "utf8");
    // Adds a statement that fails after all the others, inside the same psql.
    writeFileSync(file, original.replace("  backup:\n", `  backup:\n    entrypoint: [sh, -c, 'case "$$2" in *restore.sql*) exec "$$0" -c "$$(printf %s "$$2" | sed "s#-f /tmp/restore.sql\\$$#-f /tmp/restore.sql -c \\"select 1/0\\"#")" ;; *) exec "$$0" "$$@" ;; esac']\n`));
    result = restore(`${first.slice(0, 15)} --replace`);
    writeFileSync(file, original);
    expect("it says the database is as it was", result.status !== 0 && /division by zero/.test(result.text) && result.text.includes("It is as it was before"), result.text);
    expect("and it is, every row", allRows() === rowsBefore, `${rowsBefore}\n--- now\n${allRows()}`);
    expect("the site is running again", await siteWorks());

    console.log("\nAn older dump, from before a picture was removed, with --replace");
    result = restore(`${first.slice(0, 15)} --replace`);
    expect("it works", result.status === 0, result.text);
    expect("every row is as it was that night", allRows() === rowsThen, `${rowsThen}\n--- now\n${allRows()}`);
    expect("the removed picture is back too", pictureBytes() === bytesThen, `${bytesThen}\n--- now\n${pictureBytes()}`);
    expect("a dump of what was there is on the server", /before-restore\.dump/.test(shell(`ls backups/${project}`)), shell(`ls backups/${project}`));

    console.log("\nforget-member, as the server runs it");
    result = script("bash server/ops.sh forget-member ana@example.com");
    expect("it shows and deletes nothing", result.status === 0 && result.text.includes("Pictures: 2, 0.2 MB") && result.text.includes("Files: 1, 9.5 MB") && result.text.includes("Nothing was deleted"), result.text);
    result = script("bash server/ops.sh forget-member ana@example.com --yes");
    expect("with --yes the rows and files are gone", result.status === 0 && sql("select count(*) from members where id = 'ana'") === "0" && !ana.some((id) => pictureBytes().includes(id)), result.text);
    result = script("bash server/ops.sh forget-member nobody@example.com --yes");
    expect("an unknown address is refused", result.status !== 0 && result.text.includes("No member has the address"), result.text);

    console.log("\nA new server that runs a night before its restore");
    loseServer();
    must(release(oldVersion));
    const [kept, hits] = [outside(), await signs()];
    result = night();
    expect("the night refuses", result.status !== 0 && result.text.includes("didn't make and didn't restore"), result.text);
    expect("nothing outside changed, and no sign of life", JSON.stringify(outside()) === JSON.stringify(kept) && (await signs()) === hits, outside().join("\n"));

    console.log("\nAn older backup with a newer version, on a server that was released but has no data");
    result = restore(`${second.slice(0, 15)} --version ${newVersion}`);
    expect("it works without --replace", result.status === 0 && result.text.includes(`goes online with version ${newVersion}`), result.text);
    expect("the tables are brought up to date", sql("select count(*) from information_schema.columns where table_name = 'topics' and column_name = 'color'") === "1" && sql("select count(*) from members") === "3", result.text);

    console.log("\nAn older version than the backup's");
    must(night());
    const newer = dumps().at(-1)!;
    result = restore(`latest --replace --version ${oldVersion}`);
    expect("refused, and it says which it needs", newer.endsWith(`-${newVersion}.dump`) && result.status !== 0 && result.text.includes(`is from version ${newVersion}. Version ${oldVersion} is older`), result.text);
    rclone(["copyto", `backup:dumps/${newer}`, `backup:dumps/${newer.slice(0, 15)}-999.0.0.dump`]);
    result = restore("latest --replace");
    expect("with no image new enough, it names the version and stops", result.status !== 0 && result.text.includes("needs version 999.0.0 or newer") && (await siteWorks()), result.text);
    rclone(["deletefile", `backup:dumps/${newer.slice(0, 15)}-999.0.0.dump`]);

    console.log("\nThe list");
    result = restore("");
    expect("it shows each backup with its version", result.status === 0 && result.text.includes(`version ${oldVersion}`) && result.text.includes(`version ${newVersion}`), result.text);

    console.log("\nA backup that lacks a picture, and one that is damaged");
    // One without a second copy in deleted/, where a restore would rightly find it.
    const names = outside().map((l) => l.split(" ")[0]!);
    const some = names.find((name) => name.startsWith("pictures/") && !names.some((other) => other.startsWith("deleted/") && other.endsWith(name.slice(9))))!;
    rclone(["moveto", `backup:${some}`, "backup:aside/one"]);
    result = restore("latest --replace");
    expect("refused, and it names it", result.status !== 0 && result.text.includes("lacks 1 of its") && result.text.includes(some.slice(9)), result.text);
    result = restore("latest --replace --without-missing-pictures");
    expect("unless asked to go on without", result.status === 0 && result.text.includes("These pictures were not in the backup"), result.text);
    rclone(["moveto", "backup:aside/one", `backup:${some}`]);
    const rows = allRows();
    rclone(["rcat", `backup:dumps/${newer}`], Buffer.from("PGDMP, and then nothing that fits"));
    result = restore("latest --replace");
    expect("a damaged dump changes nothing", result.status !== 0 && result.text.includes("damaged or didn't arrive in full") && allRows() === rows, result.text);

    console.log("\nKeys");
    expect("no key in anything the scripts said", !said.includes(keys.outside) && !said.includes(keys.site));
  },

  async interrupted() {
    must(release(oldVersion));
    addMember("ana", [700, 40_000]);
    must(night());
    let result: ReturnType<typeof night>;
    /** So one case that leaves the site down doesn't fail the ones after it. */
    const siteBack = async () => {
      if (!(await siteWorks())) release(oldVersion);
    };

    console.log("\nThe output of a restore is cut off, as by a connection that drops");
    result = script("bash backup/restore.sh latest --replace | sed '/There is data here/q'");
    expect("it got as far as stopping the site, and the site works", result.text.includes("There is data here") && !result.text.includes("Restored dumps/") && (await siteWorks()), result.text);
    await siteBack();

    console.log("\nThe same, run the way bun run server does it");
    run(["rm", "-f", "restore.log"]);
    script("bash -c 'set -o pipefail; bash backup/restore.sh latest --replace 2>&1 | tee -p -a restore.log' | head -n 3");
    const log = shell("for i in $(seq 120); do grep -q '^Restored dumps' restore.log && break; sleep 1; done; cat restore.log");
    expect("the restore finishes, and the log says so", log.includes("Restored dumps/") && log.includes("requests for deletion") && (await siteWorks()), log);
    await siteBack();

    console.log("\nA night that starts while a restore runs");
    result = script("bash -c 'bash backup/restore.sh latest --replace >r.log 2>&1 & r=$!; sleep 4; bash backup/nightly.sh >n.log 2>&1; n=$?; wait $r; echo $? $n; cat r.log n.log'");
    expect("the night waits, and both work", result.text.startsWith("0 0") && result.text.includes("Waiting for it") && (await siteWorks()), result.text);
    await siteBack();

    console.log("\nA restore that was killed left a dump behind");
    shell(`mkdir -p state/${project}/restore.killed && echo dump >state/${project}/restore.killed/dump`);
    must(night());
    expect("the next night clears it away", shell(`ls -d state/${project}/restore.* 2>/dev/null`) === "", shell(`ls state/${project}`));

    console.log("\nA night after a restore without two missing pictures, one of which the server still has");
    const [lost, kept] = outside().filter((l) => l.startsWith("pictures/")).map((l) => l.split(" ")[0]!.slice(9));
    for (const id of [lost, kept]) rclone(["moveto", `backup:pictures/${id}`, `backup:aside/${id}`]);
    rclone(["deletefile", `images:${lost}`]);
    result = restore("latest --replace --without-missing-pictures");
    expect("the restore works, and only the row of the one that is gone for good went", result.status === 0 && sql("select id from images") === kept, `${sql("select id from images")}\n${result.text}`);
    const hits = await signs();
    result = night();
    expect("the night works again", result.status === 0 && (await signs()) === hits + 1, result.text);
    await siteBack();

    console.log("\nA restore after release back, when the newer version has other setup files");
    const nginx = join(folder, "nginx.conf");
    writeFileSync(nginx, `${readFileSync(nginx, "utf8")}\n# changed in the newer version\n`);
    must(release(newVersion));
    must(release("back"));
    // The newest dump may be the newer version's, so name one of the old one.
    const old = dumps().filter((name) => name.endsWith(`-${oldVersion}.dump`)).at(-1)!;
    result = restore(`${old.slice(0, 15)} --replace --version ${oldVersion}`);
    expect("it works, and the site runs", result.status === 0 && (await siteWorks()), result.text);
  },

  async outside() {
    must(release(oldVersion));
    const ana = addMember("ana", [700, 40_000, 1_200_000]);
    must(night());
    const settingsFile = join(folder, "server.env");
    const settings = readFileSync(settingsFile, "utf8");
    const changed = async (name: string, value: string, work: () => Promise<void>) => {
      writeFileSync(settingsFile, settings.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`));
      try {
        await work();
      } finally {
        writeFileSync(settingsFile, settings);
      }
    };
    // `outside()` reads the settings file too, so a wrong setting is in it only while the night runs.
    const wrongSetting = async (what: string, name: string, value: string, expected: string) => {
      const [before, hits] = [outside(), await signs()];
      let result!: ReturnType<typeof night>;
      await changed(name, value, async () => void (result = night()));
      expect(`${what}: the night fails and says why`, result.status !== 0 && result.text.includes(expected) && result.text.includes("The night failed"), result.text);
      expect(`${what}: no sign of life, the site runs, nothing outside changed`, (await signs()) === hits && (await siteWorks()) && JSON.stringify(outside()) === JSON.stringify(before), result.text);
    };

    console.log("\nThe storage outside can't be reached, or the key is wrong");
    await wrongSetting("unreachable", "BACKUP_S3_ENDPOINT", "http://172.17.0.1:9", "The storage outside can't be used");
    await wrongSetting("wrong key", "BACKUP_S3_SECRET_ACCESS_KEY", "not-the-key", "The storage outside can't be used");

    console.log("\nThe storage outside is full, or answers nonsense with 200");
    await withMode("full=1", () => failedNight("full", "The night failed"));
    await withMode("nonsense=1", () => failedNight("nonsense to everything", "The night failed"));
    await withMode("swallow=1", () => failedNight("says 200 and keeps nothing", "The night failed"));

    console.log("\nWhat comes back from outside differs from what was sent");
    await withMode("differ=1", () => failedNight("differs", "isn't the one that was sent", { unchanged: false }));
    expect("it never got a place among the dumps", dumps().length === 1, dumps().join("\n"));

    console.log("\nThe dump is cut off");
    const setups = join(folder, "state", project, "setups");
    const file = join(setups, readdirSync(setups)[0]!, "compose.yml");
    const original = readFileSync(file, "utf8");
    writeFileSync(file, original.replace("  backup:\n", `  backup:\n    entrypoint: [sh, -c, 'case "$$2" in *pg_dump*) "$$0" "$$@" | head -c 3000 ;; *) exec "$$0" "$$@" ;; esac']\n`));
    await failedNight("cut off", "The dump can't be read back");
    writeFileSync(file, original);

    console.log("\nA picture is missing in the site's storage");
    rclone(["moveto", `images:${ana[0]}`, "backup:aside/one"]);
    await lostNight("one lost", "The site's storage lacks 1 of the 3 pictures");
    for (const id of ana.slice(1)) rclone(["moveto", `images:${id}`, `backup:aside/${id}`]);
    await lostNight("storage empty", "The site's storage lacks 3 of the 3 pictures");
    rclone(["moveto", "backup:aside/one", `images:${ana[0]}`]);
    for (const id of ana.slice(1)) rclone(["moveto", `backup:aside/${id}`, `images:${id}`]);

    console.log("\nThe copy outside lacks a picture the database knows");
    await withMode(`hide=${ana[2]}`, async () => {
      await failedNight("missing outside", "The copy outside lacks 1 pictures", { unchanged: false });
      await misbehave(mode);
      const result = night();
      await misbehave();
      expect("the log names it", result.text.includes(ana[2]!), result.text);
    });

    console.log("\nThe alert service doesn't know the address");
    await changed("BACKUP_ALIVE_URL", `http://172.17.0.1:${farPort}/_alive/unknown`, async () => {
      const result = night();
      expect("the night says so and fails", result.status !== 0 && result.text.includes("the service doesn't know the address"), result.text);
    });

    console.log("\nAnd when all is well again");
    const hits = await signs();
    const result = night();
    expect("a night works, with its sign of life", result.status === 0 && (await signs()) === hits + 1, result.text);
    expect("no key in anything the scripts said", !said.includes(keys.outside) && !said.includes(keys.site));
  },

  async time() {
    must(release(oldVersion));
    addMember("ana", [700]);
    must(night());
    const made = dumps()[0]!;
    const fake = (ago: number) => `${day(ago)}-030000-${oldVersion}.dump`;
    const copy = (name: string) => rclone(["copyto", `backup:dumps/${made}`, `backup:dumps/${name}`]);
    let result: ReturnType<typeof night>;

    console.log("\nNine old dumps, after a long time without nights: the newest 7 stay");
    const long = [40, 41, 42, 43, 44, 45, 46, 47, 48].map(fake);
    long.forEach(copy);
    must(night());
    let left = dumps();
    expect("two new ones and the 5 newest old ones", left.length === 7 && long.slice(0, 5).every((name) => left.includes(name)) && long.slice(5).every((name) => !left.includes(name)), left.join("\n"));

    console.log("\n30 days passed, by the date in the name");
    const young = [1, 2, 3, 4, 5, 6, 7, 29].map(fake);
    young.forEach(copy);
    copy(fake(30));
    for (const ago of [29, 30, 400]) rclone(["rcat", `backup:deleted/${day(ago)}/x${ago}`], Buffer.from("gone"));
    shell(`cd backups/${project} && touch ${day(31)}-030000-before-${oldVersion}.dump ${day(2)}-030000-before-${oldVersion}.dump ${day(31)}-030000-before-restore.dump`);
    must(night());
    left = dumps();
    expect("every dump younger than 30 days stays, also beyond 7", young.every((name) => left.includes(name)), left.join("\n"));
    expect("every older one is gone", !left.includes(fake(30)) && long.every((name) => !left.includes(name)), left.join("\n"));
    const files = outside();
    expect("deleted pictures go after 30 days, by the folder's name", files.some((l) => l.startsWith(`deleted/${day(29)}/`)) && !files.some((l) => l.startsWith(`deleted/${day(30)}/`) || l.startsWith(`deleted/${day(400)}/`)), files.join("\n"));
    const local = shell(`ls backups/${project}`);
    expect("so do the dumps on the server", !local.includes(day(31)) && local.includes(`${day(2)}-030000-before`), local);

    console.log("\nTwo nights at once");
    let count = dumps().length;
    result = script("bash -c 'bash backup/nightly.sh >a.log 2>&1 & a=$!; bash backup/nightly.sh >b.log 2>&1; b=$?; wait $a; echo $? $b; cat a.log b.log'");
    expect("both work, one after the other", result.text.startsWith("0 0") && result.text.includes("Waiting for it") && dumps().length === count + 2, result.text);

    console.log("\nA night during a release");
    count = dumps().length;
    result = script(`bash -c 'bash server/release.sh ${newVersion} >r.log 2>&1 & r=$!; sleep 1; bash backup/nightly.sh >n.log 2>&1; n=$?; wait $r; echo $? $n; cat r.log n.log'`);
    expect("the night waits, and both work", result.text.startsWith("0 0") && result.text.includes("Waiting for it") && dumps().length === count + 1 && dumps().at(-1)!.endsWith(`-${newVersion}.dump`), result.text);
    result = script(`bash -c 'bash backup/nightly.sh >n.log 2>&1 & n=$!; sleep 1; bash server/release.sh ${newVersion} >r.log 2>&1; r=$?; wait $n; echo $? $r; cat n.log r.log'`);
    expect("a release during a night stops and changes nothing", result.text.startsWith("0 1") && result.text.includes("Nothing was changed") && (await siteWorks()), result.text);
    count = dumps().length;
    result = script(`bash -c 'flock state/${project}/lock sleep 20 & sleep 1; PATRIA_WAIT=2 bash backup/nightly.sh; echo exit $?; wait'`);
    expect("a night that would wait too long stops, and does nothing", result.text.includes("No backup this time") && result.text.includes("exit 1") && dumps().length === count, result.text);
  },
};

/** The outside world of one group: a second SeaweedFS, and a proxy in front of it that can misbehave. */
const proxy = `
import http from "node:http";
let mode = new URLSearchParams(), hits = 0;
http.createServer((request, response) => {
  const url = new URL(request.url, "http://x");
  if (url.pathname.startsWith("/_alive")) { hits++; return response.end(url.pathname.endsWith("unknown") ? "OK (not found)" : "OK"); }
  if (url.pathname === "/_hits") return response.end(String(hits));
  if (url.pathname === "/_mode") { mode = url.searchParams; return response.end("ok"); }
  const answer = (status, body) => { request.resume(); request.on("end", () => { response.writeHead(status, { "content-type": "application/xml" }); response.end(body); }); };
  if (mode.has("nonsense")) return answer(200, "<html>Welcome to the hotel network. Please sign in.</html>");
  if (mode.has("full") && request.method === "PUT") return answer(507, "<Error><Code>InsufficientStorage</Code><Message>The storage is full.</Message></Error>");
  if (mode.has("swallow") && request.method === "PUT") return answer(200, "");
  const on = http.request({ host: "s3", port: 8333, path: request.url, method: request.method, headers: request.headers }, (from) => {
    const parts = [];
    from.on("data", (part) => parts.push(part));
    from.on("end", () => {
      let body = Buffer.concat(parts);
      const headers = { ...from.headers };
      if (mode.has("differ") && request.method === "GET" && request.url.includes("/incoming/") && from.statusCode === 200 && body.length) body[body.length - 1] ^= 1;
      if (mode.has("hide") && request.method === "GET" && body.includes("<ListBucketResult")) body = Buffer.from(body.toString().replace(/<Contents>[\\s\\S]*?<\\/Contents>/g, (one) => (one.includes(mode.get("hide")) ? "" : one)));
      if (request.method !== "HEAD") { delete headers["transfer-encoding"]; headers["content-length"] = String(body.length); }
      response.writeHead(from.statusCode, headers);
      response.end(body);
    });
  });
  on.on("error", () => { response.writeHead(502); response.end(); });
  request.pipe(on);
}).listen(9000);
`;
const farCompose = `services:
  s3:
    image: chrislusf/seaweedfs:4.59
    command: server -dir=/data -ip=127.0.0.1 -ip.bind=127.0.0.1 -volume.max=0 -master.volumeSizeLimitMB=1024 -s3 -s3.ip.bind=0.0.0.0 -s3.port=8333 -s3.port.iceberg=0 -s3.port.lance=0
    environment:
      AWS_ACCESS_KEY_ID: outside
      AWS_SECRET_ACCESS_KEY: ${keys.outside}
    healthcheck:
      test: [CMD, wget, -q, -O, /dev/null, "http://127.0.0.1:8333/healthz"]
      interval: 10s
      start_period: 60s
      start_interval: 1s
  proxy:
    image: node:24.24.0-alpine
    command: [node, /proxy.mjs]
    volumes: ["./proxy.mjs:/proxy.mjs:ro"]
    # On Docker's own bridge for the site's containers, on this PC's loopback for the test. Not on the network.
    ports: ["172.17.0.1:${farPort}:9000", "127.0.0.1:${farPort}:9000"]
    init: true
`;
const farDown = () => run(["docker", "compose", "--progress", "quiet", "--project-name", far, "--file", "far.yml", "down", "--volumes", "--timeout", "1"], { mayFail: true, stdio: "ignore" });

function clear() {
  if (existsSync(join(folder, "server.env"))) run([...composeArgs("0"), "down", "--volumes", "--timeout", "1"], { mayFail: true, stdio: "ignore" });
  if (existsSync(join(folder, "far.yml"))) farDown();
  // By name too: when an earlier run was cut off, the files that describe these may be gone.
  run(["docker", "rm", "--force", "--volumes", `${far}-s3-1`, `${far}-proxy-1`, `${project}-nginx-1`, `${project}-app-1`, `${project}-db-1`, `${project}-storage-1`], { mayFail: true, cwd: root });
  run(["docker", "volume", "rm", `${project}_db`, `${project}_storage`], { mayFail: true, cwd: root });
  for (let tries = 20; ; tries--) {
    try {
      return rmSync(folder, { recursive: true, force: true });
    } catch (error) {
      if (!tries) throw error;
      Bun.sleepSync(250);
    }
  }
}

async function one(group: () => Promise<void>) {
  clear();
  mkdirSync(folder, { recursive: true });
  // What a server has of this repository: only the deploy folder.
  for (const part of ["server", "backup"]) mkdirSync(join(folder, part));
  for (const file of ["compose.yml", "nginx.conf", "server/release.sh", "server/ops.sh", "backup/compose.backup.yml", "backup/backup-lib.sh", "backup/nightly.sh", "backup/restore.sh"]) copyFileSync(join(root, "deploy", file), join(folder, file));
  for (const breaking of broken) {
    const [file, from, to] = breaks[breaking] ?? (() => { throw new Error(`Use one of: ${Object.keys(breaks).join(", ")}`); })();
    const text = readFileSync(join(folder, file), "utf8");
    if (!text.includes(from)) throw new Error(`--break ${breaking}: ${file} no longer has that line.`);
    writeFileSync(join(folder, file), text.replace(from, () => to));
    console.log(`Broken on purpose: ${breaking} (${file})`);
  }
  ensureSettings(stack, folder);
  const values: Record<string, string> = {
    BACKUP_S3_ENDPOINT: `http://172.17.0.1:${farPort}`,
    BACKUP_S3_ACCESS_KEY_ID: "outside",
    BACKUP_S3_SECRET_ACCESS_KEY: keys.outside,
    BACKUP_S3_REGION: "us-east-1",
    BACKUP_S3_PROVIDER: "SeaweedFS",
    BACKUP_ALIVE_URL: `http://172.17.0.1:${farPort}/_alive/${createHash("sha256").update(project).digest("hex").slice(0, 12)}`,
  };
  let settings = readFileSync(join(folder, "server.env"), "utf8");
  for (const [name, value] of Object.entries(values)) settings = settings.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`);
  writeFileSync(join(folder, "server.env"), settings);
  keys.site = /^S3_SECRET_ACCESS_KEY=(.*)$/m.exec(settings)![1]!;
  writeFileSync(join(folder, "proxy.mjs"), proxy);
  writeFileSync(join(folder, "far.yml"), farCompose);
  try {
    run(["docker", "compose", "--progress", "quiet", "--project-name", far, "--file", "far.yml", "up", "--detach", "--wait"]);
    // The owner makes the bucket by hand, and here it's this.
    rclone(["mkdir", "out:patria-backup"], undefined, ["-e", "RCLONE_CONFIG_OUT_NO_CHECK_BUCKET=false"]);
    await group();
  } catch (error) {
    failures++;
    console.log(`  ✗ ${error instanceof Error ? error.message : error}`);
  } finally {
    clear();
  }
  for (const [what, seconds] of Object.entries(took)) console.log(`  ${what}: ${seconds.map((s) => s.toFixed(0)).join(", ")} seconds`);
  return failures;
}

/** Two versions: the second has one migration more. Numbers no real release and no other test uses. */
function makeVersions() {
  const image = (from: string, version: string, lines: string[] = []) =>
    linux(["docker", "build", "--quiet", "--tag", `patria-learn:${version}`, "-"], {
      input: [`FROM ${from}`, ...lines, `ENV APP_VERSION=${version}`].join("\n"),
      stdio: ["pipe", "ignore", "pipe"],
    });
  const base = process.env.PATRIA_BACKUP_IMAGE;
  if (base) image(base, oldVersion);
  else buildFromFolder(oldVersion);
  const newest = JSON.parse(readFileSync(join(root, "packages/web/drizzle/meta/_journal.json"), "utf8")).entries.at(-1) as { when: number };
  const entry = { version: "7", when: newest.when + 1_000, tag: "9001_color", breakpoints: true };
  const add = `const fs=require("fs");const p="drizzle/meta/_journal.json";const j=JSON.parse(fs.readFileSync(p));j.entries.push({idx:j.entries.length,...${JSON.stringify(entry)}});fs.writeFileSync(p,JSON.stringify(j));fs.writeFileSync("drizzle/9001_color.sql",'ALTER TABLE "topics" ADD COLUMN "color" text;')`;
  image(`patria-learn:${oldVersion}`, newVersion, ["USER root", `RUN echo ${Buffer.from(add).toString("base64")} | base64 -d > /tmp/add.cjs && node /tmp/add.cjs && rm /tmp/add.cjs`, "USER node"]);
}
const removeImages = () => linux(["docker", "rmi", "--force", `patria-learn:${oldVersion}`, `patria-learn:${newVersion}`], { mayFail: true, stdio: "ignore" });

/** Runs this script once more for each group, and shows what each one said. */
async function all() {
  console.log("Making the versions to try...");
  makeVersions();
  const results: number[] = [];
  const waiting = [...names];
  const worker = async () => {
    for (let name = waiting.shift(); name; name = waiting.shift()) {
      const start = Date.now();
      const child = Bun.spawn(["bun", import.meta.path, name], { stdout: "pipe", stderr: "pipe" });
      const [text, errors, status] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
      console.log(`\n--- ${name}, ${Math.round((Date.now() - start) / 1000)} seconds ---\n${text}${errors}`);
      results.push(status);
    }
  };
  // Two at a time: this PC also runs other things.
  await Promise.all([worker(), worker()]);
  removeImages();
  const bad = results.filter((status) => status !== 0).length;
  console.log(bad ? `\n${bad} of ${results.length} groups failed.` : "Everything went as it should.");
  return bad;
}

if (wanted === "versions") {
  makeVersions();
  process.exit(0);
}
const group = groups[wanted ?? ""];
if (wanted && !group) throw new Error(`Unknown group "${wanted}". Use one of: ${names.join(", ")}`);
process.exit((await (group ? one(group) : all())) ? 1 : 0);
