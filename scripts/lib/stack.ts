/** Runs the Docker setup in deploy/ from a PC. On Windows, Docker lives in WSL. */
import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const root = join(import.meta.dirname, "../..");
const deploy = join(root, "deploy");
const inLinux = process.platform === "win32" ? ["wsl", "-e"] : [];

export interface Stack {
  /** The Docker project. Each one has its own containers, database and images. */
  project: string;
  /** The settings file in deploy/. */
  settings: string;
  /** Where nginx listens on this PC. */
  address: string;
  files: string[];
}
const base = ["compose.yml"];
/** The site while you build it. */
export const devStack: Stack = { project: "patria-learn-dev", settings: "dev.env", address: "127.0.0.1:4100", files: [...base, "compose.dev.yml"] };
/** Stands in for the server until there is one. Only deploy/release.sh changes it. */
export const serverStack: Stack = { project: "patria-learn", settings: "server.env", address: "127.0.0.1:4200", files: base };
/** Made for one test run and thrown away after it. */
export const testStack: Stack = { project: "patria-learn-test", settings: "test.env", address: "127.0.0.1:4300", files: base };

/** Runs a command in deploy/, in WSL on Windows. Stops the script when it fails. */
export function linux(command: string[], options: SpawnSyncOptions & { mayFail?: boolean } = {}) {
  const [program = "", ...args] = [...inLinux, ...command];
  const { mayFail, ...rest } = options;
  const result = spawnSync(program, args, { cwd: deploy, stdio: "inherit", maxBuffer: 1e9, ...rest });
  if (result.error) throw result.error;
  if (result.status !== 0 && !mayFail) {
    if (result.stderr) console.error(String(result.stderr));
    throw new Error(`"${command.join(" ")}" failed`);
  }
  return result;
}

export function compose(stack: Stack, version: string, ...args: string[]) {
  return linux([
    "env", `APP_VERSION=${version}`, `SETTINGS_FILE=${stack.settings}`,
    "docker", "compose", "--progress", "quiet", "--project-name", stack.project, "--env-file", stack.settings, ...stack.files.flatMap((file) => ["--file", file]),
    ...args,
  ]);
}

/** Makes the settings file with random passwords, unless it's there already. */
export function ensureSettings(stack: Stack) {
  const file = join(deploy, stack.settings);
  if (existsSync(file)) return;
  const example = readFileSync(join(deploy, "settings.example.env"), "utf8");
  const text = example
    .replace(/^WEB_ADDRESS=.*$/m, `WEB_ADDRESS=${stack.address}`)
    .replace(/^(POSTGRES_PASSWORD|S3_SECRET_ACCESS_KEY)=$/gm, (_, name) => `${name}=${randomBytes(24).toString("hex")}`)
    .replace(/^# The settings of one server\.[\s\S]*?\n\n/, `# Made by the scripts for ${stack.project}. Not in Git.\n\n`);
  writeFileSync(file, text, { mode: 0o600 });
  console.log(`Made deploy/${stack.settings} with random passwords.`);
}

/** Starts the database and the image storage, and brings both up to date. */
export function prepare(stack: Stack, version: string) {
  ensureSettings(stack);
  compose(stack, version, "up", "--detach", "--no-build", "--wait", "db", "storage");
  for (const step of ["settings", "migrate", "confirm", "storage"]) compose(stack, version, "run", "--rm", "--no-deps", "-T", "ops", step);
}

/** Starts everything and opens the pages to see that they work. */
export function start(stack: Stack, version: string) {
  prepare(stack, version);
  compose(stack, version, "up", "--detach", "--no-build", "--wait", "--wait-timeout", "90", "app", "nginx");
  compose(stack, version, "run", "--rm", "--no-deps", "-T", "ops", "smoke", "http://nginx");
}

/** Builds the app image from this folder, as it is now. */
export function buildFromFolder(version: string) {
  linux(["docker", "build", "--quiet", "--file", "Dockerfile", "--build-arg", `APP_VERSION=${version}`, "--tag", `patria-learn:${version}`, ".."]);
}
