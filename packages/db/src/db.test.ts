import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { createDb } from "./index.js";

describe("db schema", () => {
  it("initializes and creates tables", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dil-db-"));
    const dbPath = path.join(dir, "test.db");
    const db = createDb({ path: dbPath });
    const rows = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as Array<{ name: string }>;
    const names = rows.map((r) => r.name);
    expect(names).toContain("repos");
    expect(names).toContain("repo_files");
    expect(names).toContain("dependencies");
  });
});

