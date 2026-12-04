import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// DB_* for a local run come from .env (as in prisma.config.ts); variables
// already set (CI) win. The test workers inherit this environment.
if (existsSync(".env")) process.loadEnvFile(".env");

// Opt-in tests against a real MySQL (see __tests__/integration/), run apart
// from the unit suite in the node environment with the real generated Prisma client.
export default defineConfig({
  test: {
    environment: "node",
    pool: "forks",
    // The files share one database, and concurrent fixture cleanups of the
    // location tree can deadlock in InnoDB: run the files one at a time.
    fileParallelism: false,
    include: ["__tests__/integration/**/*.int.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: [{ find: "@", replacement: path.resolve(__dirname, ".") }],
  },
});
