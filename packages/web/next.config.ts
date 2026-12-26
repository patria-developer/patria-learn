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
  // `forbidden()` answers 403 with app/forbidden.tsx.
  experimental: { agentUpgrade: false, authInterrupts: true },
  // For every page: the browser doesn't guess what a file is, other sites learn only where a visitor came from, and
  // none of them can show a page of ours inside theirs, to get a click on it.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      ],
    },
    // The last match wins, also over what the address itself sends. A picture opened on its own page runs nothing.
    { source: "/images/:id", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; sandbox" }] },
    // The same for a file, should a browser show it after all.
    { source: "/files/:id", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; sandbox" }] },
  ],
};

export default config;
