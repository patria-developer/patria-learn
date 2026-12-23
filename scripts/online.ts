/**
 * `bun run online`: makes deploy/online.env, the one file with every setting of the server, or completes it.
 * Then says what is still empty and checks what can be checked without sending anything. Never shows a secret.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { checkOnline, makeOnline } from "./lib/online";
import { certificates, exampleSettings, onlineFile } from "./lib/server";

const file = onlineFile;
const example = exampleSettings();
const old = existsSync(file) ? readFileSync(file, "utf8") : undefined;
const text = makeOnline(example, old);
mkdirSync(join(dirname(file), "certificates"), { recursive: true });
if (text !== old) writeFileSync(file, text, { mode: 0o600 });
console.log(old === undefined ? "Made deploy/online.env, with new random passwords." : text === old ? "deploy/online.env: nothing to add." : "Added what was missing to deploy/online.env. What was filled in stays.");

const { empty, wrong, warnings, blocking } = checkOnline(text, example, certificates());
const list = (title: string, lines: string[]) => {
  if (lines.length) console.log(`\n${title}\n${lines.map((line) => `  - ${line}`).join("\n")}`);
};
list("Wrong:", wrong);
list("Still empty:", empty);
list("Look at:", warnings);
if (!["id_ed25519", "id_rsa", "id_ecdsa"].some((name) => existsSync(join(homedir(), ".ssh", name)))) {
  console.log("\nThis PC has no SSH key yet. Make one: ssh-keygen -t ed25519 (step 2).");
}
console.log(
  blocking.length
    ? "\nThe site can't go online yet. docs/going-online.md has the steps in order."
    : `\nEnough is filled in to go online: bun run server setup, then bun run release <version>.${empty.length ? " The empty ones can follow." : ""}`,
);
