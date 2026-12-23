/** `bun run up`: builds the site and starts it with its database and image storage. `bun run down` stops it. */
import { buildFromFolder, compose, devStack, ensureSettings, sleepyLinux, start } from "./lib/stack";

if (process.argv[2] === "down") {
  ensureSettings(devStack);
  compose(devStack, "dev", "down");
  console.log("Stopped. The database and the images are kept for next time.");
} else {
  console.log("Building the site...");
  buildFromFolder("dev");
  start(devStack, "dev");
  console.log(`\nThe site is at http://${devStack.address}`);
  if (sleepyLinux) console.log("Keep a WSL window open, or the site stops.");
}
