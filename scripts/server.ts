/**
 * `bun run server <command>`: what the owner asks of the server, without typing a Docker command.
 * The server and its settings come from deploy/online.env.
 */
import { spawnSync } from "node:child_process";
import { checkOnline, quote, stopsServer } from "./lib/online";
import { exampleSettings, folder, online, reach, sendFiles, ssh, stop } from "./lib/server";
import { root } from "./lib/stack";

const usage = `bun run server <command>
  setup                        make a fresh server ready. Running it again changes nothing
  status                       what runs, which version, the disk, the last backup
  nightly [--adopt]            back up now
  restore                      list the backups
  restore <time|latest> [--replace] [--version <v>] [--without-missing-pictures]
  forget-member <email> [--yes]
  logs [app|nginx|db|storage|nightly|alive|release|restore]`;

const [command = "", ...args] = process.argv.slice(2);
const target = online();
if (!["setup", "status", "nightly", "restore", "forget-member", "logs"].includes(command)) stop(usage);
if (!target) stop("There is no deploy/online.env, so no server is known. Make it with: bun run online");
const { server, text, files } = target;
const wrong = stopsServer(command, checkOnline(text, exampleSettings(), files).wrong);
if (!server || wrong.length) stop(wrong.join("\n") || "SERVER is empty in deploy/online.env. See: bun run online");

/** Runs one of the scripts on the server, and ends like it did. */
function there(words: string[]) {
  const { ok } = ssh(server, `cd ${folder} && ${words.map(quote).join(" ")}`, { mayFail: true });
  process.exit(ok ? 0 : 1);
}

if (command === "setup") {
  const changed = spawnSync("git", ["status", "--porcelain", "--", "deploy"], { cwd: root, encoding: "utf8" }).stdout.trim();
  if (changed) stop(`The server gets the files of the last commit, and these in deploy/ aren't committed:\n${changed}`);
  reach(server, { setUp: false });
  sendFiles(target, "HEAD");
  ssh(server, `cd ${folder} && bash server/setup-server.sh`);
  // A new connection, so the settings for signing in are proven and not only written.
  if (!ssh(server, "true", { mayFail: true }).ok) stop("The setup ran, but a new sign-in doesn't work. Use the console of your hosting company and remove /etc/ssh/sshd_config.d/00-patria.conf.");
  console.log("\nA new sign-in to the server works.");
} else if (command === "status") {
  there(["bash", "server/status.sh"]);
} else if (command === "nightly") {
  there(["bash", "backup/nightly.sh", ...args]);
} else if (command === "restore") {
  // restore.sh says itself what it doesn't know. As for a release: its output also goes to restore.log there,
  // and it finishes even when the connection drops.
  there(["bash", "-c", `set -o pipefail; bash backup/restore.sh ${args.map(quote).join(" ")} 2>&1 | tee -p -a restore.log`]);
} else if (command === "forget-member") {
  const [email, ...flags] = args;
  if (!email?.includes("@") || email.startsWith("-") || flags.some((flag) => flag !== "--yes")) stop(usage);
  there(["bash", "server/ops.sh", "forget-member", email, ...flags]);
} else {
  const [what = "app"] = args;
  if (["app", "nginx", "db", "storage"].includes(what)) there(["docker", "logs", "--tail", "200", `patria-learn-${what}-1`]);
  if (["nightly", "alive"].includes(what)) there(["journalctl", "--no-pager", "-n", "200", "-u", `patria-${what}`]);
  if (["release", "restore"].includes(what)) there(["tail", "-n", "200", `${what}.log`]);
  stop(usage);
}
