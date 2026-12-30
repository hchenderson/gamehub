import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/firestore-rules.test.ts", "tests/data-continuity.test.ts"],
    env: { FIREBASE_ADMIN_PROJECT_ID: "demo-gamehub-test" },
    testTimeout: 20_000,
  },
});
