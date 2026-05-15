import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { analyzeReality } from "./index.js";

async function mkTmpDir(): Promise<string> {
  return await fs.mkdtemp(path.join(os.tmpdir(), "dil-reality-"));
}

describe("analyzeReality", () => {
  it("builds a relative import graph with index resolution", async () => {
    const root = await mkTmpDir();
    await fs.mkdir(path.join(root, "src", "utils"), { recursive: true });

    await fs.writeFile(
      path.join(root, "src", "index.ts"),
      [
        "import { x } from './utils';",
        "import('./utils/helper');",
        "const y = require('./utils/helper');",
        "export * from './utils/helper';",
        "console.log(x, y);"
      ].join("\n"),
      "utf8"
    );
    await fs.writeFile(path.join(root, "src", "utils", "index.ts"), "export const x = 1;", "utf8");
    await fs.writeFile(path.join(root, "src", "utils", "helper.ts"), "export const h = 2;", "utf8");
    await fs.writeFile(path.join(root, "src", "unused.ts"), "export const u = 3;", "utf8");

    const files = [
      { path: "src/index.ts", isJsTs: true },
      { path: "src/utils/index.ts", isJsTs: true },
      { path: "src/utils/helper.ts", isJsTs: true },
      { path: "src/unused.ts", isJsTs: true }
    ];

    const r = await analyzeReality({ rootPath: root, files });
    expect(r.edges.map((e) => `${e.fromPath}->${e.toPath}`)).toEqual(
      expect.arrayContaining([
        "src/index.ts->src/utils/index.ts",
        "src/index.ts->src/utils/helper.ts"
      ])
    );
    expect(r.unusedFiles).toContain("src/unused.ts");
  });

  it("detects entrypoints in nested app roots (monorepo)", async () => {
    const root = await mkTmpDir();
    await fs.mkdir(path.join(root, "apps", "web", "src"), { recursive: true });

    await fs.writeFile(path.join(root, "apps", "web", "src", "main.tsx"), "console.log('hello');", "utf8");
    await fs.writeFile(path.join(root, "apps", "web", "src", "unused.ts"), "export const u = 1;", "utf8");

    const files = [
      { path: "apps/web/src/main.tsx", isJsTs: true },
      { path: "apps/web/src/unused.ts", isJsTs: true }
    ];

    const r = await analyzeReality({ rootPath: root, files });
    expect(r.stats.entrypointsDetected).toBe(true);
    expect(r.stats.entrypoints).toContain("apps/web/src/main.tsx");
  });
});
