import { join } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  // The kit sits next to this package, so Next has to look one level above it.
  outputFileTracingRoot: join(import.meta.dirname, "../.."),
  transpilePackages: ["@patria/platform-kit"],
  poweredByHeader: false,
  // The rules for agents have one home: AGENTS.md at the top of the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
