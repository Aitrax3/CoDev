import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { execa } from "execa";
import { analyzeBehavior } from "./index.js";

async function mkTmpRepo(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dil-behavior-"));
  await execa("git", ["init"], { cwd: dir });
  await execa("git", ["config", "user.email", "dil@example.com"], { cwd: dir });
  await execa("git", ["config", "user.name", "DIL"], { cwd: dir });
  return dir;
}

async function commitAll(cwd: string, msg: string) {
  await execa("git", ["add", "-A"], { cwd });
  await execa("git", ["commit", "-m", msg], { cwd });
}

describe("analyzeBehavior", () => {
  it("extracts commits and file changes", async () => {
    const repo = await mkTmpRepo();
    await fs.mkdir(path.join(repo, "src"), { recursive: true });
    await fs.writeFile(path.join(repo, "src", "a.ts"), "export const a = 1;\n", "utf8");
    await commitAll(repo, "init");

    await fs.writeFile(path.join(repo, "src", "a.ts"), "export const a = 2;\n", "utf8");
    await fs.writeFile(path.join(repo, "src", "b.ts"), "export const b = 1;\n", "utf8");
    await commitAll(repo, "change");

    await execa("git", ["mv", "src/b.ts", "src/c.ts"], { cwd: repo });
    await commitAll(repo, "rename");

    const res = await analyzeBehavior(repo);
    expect(res.commits.length).toBeGreaterThanOrEqual(3);
    expect(res.fileChanges.some((c) => c.path === "src/a.ts")).toBe(true);
    expect(res.fileChanges.some((c) => c.path === "src/c.ts" && c.status.startsWith("R"))).toBe(true);
    expect(res.topFilesByChurn.length).toBeGreaterThan(0);
  });
});

