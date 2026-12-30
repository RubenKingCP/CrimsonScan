import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    // same alias as tsconfig "paths", so "@/types/..." imports work in tests
    alias: { "@": new URL("./src", import.meta.url).pathname },
  },
});
