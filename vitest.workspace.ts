import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  "packages/analysis",
  "packages/db",
  "apps/api",
  "apps/web"
]);


