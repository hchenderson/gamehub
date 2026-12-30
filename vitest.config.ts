import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    exclude: ["tests/firestore-rules.test.ts", "tests/data-continuity.test.ts", "e2e/**", "node_modules/**", ".next/**"],
    coverage: { reporter: ["text", "html"] },
  },
});
