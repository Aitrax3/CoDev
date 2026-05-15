import path from "node:path";
import fg from "fast-glob";
import { execa } from "execa";
import fs from "node:fs/promises";

export type RepoFile = {
  path: string;
  ext: string;
  bytes: number;
  isJsTs: boolean;
};

export type ScanRepoResult = {
  rootPath: string;
  files: RepoFile[];
  countsByExt: Record<string, number>;
  totalBytes: number;
};

const DEFAULT_IGNORES = [
  "**/.git/**",
  "**/node_modules/**",
  "**/dist/**",
  "**/build/**",
  "**/.next/**",
  "**/.turbo/**",
  "**/.cache/**",
  "**/coverage/**"
];

export async function scanRepo(rootPath: string): Promise<ScanRepoResult> {
  const absoluteRoot = path.resolve(rootPath);
  const entries = await fg(["**/*"], {
    cwd: absoluteRoot,
    onlyFiles: true,
    dot: true,
    unique: true,
    ignore: DEFAULT_IGNORES
  });

  const files: RepoFile[] = [];
  const countsByExt: Record<string, number> = {};
  let totalBytes = 0;

  await Promise.all(
    entries.map(async (rel) => {
      const full = path.join(absoluteRoot, rel);
      const stat = await fs.stat(full);
      if (!stat.isFile()) return;
      const ext = path.extname(rel).toLowerCase() || "";
      const isJsTs = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"].includes(ext);
      files.push({ path: rel, ext, bytes: stat.size, isJsTs });
      countsByExt[ext] = (countsByExt[ext] ?? 0) + 1;
      totalBytes += stat.size;
    })
  );

  files.sort((a, b) => a.path.localeCompare(b.path));

  return { rootPath: absoluteRoot, files, countsByExt, totalBytes };
}

export type GitMeta = {
  headSha: string | null;
  headRef: string | null;
  defaultBranch: string | null;
};

export async function readGitMeta(repoPath: string): Promise<GitMeta> {
  const cwd = path.resolve(repoPath);

  const headSha = await safeGit(cwd, ["rev-parse", "HEAD"]);
  const headRef = await safeGit(cwd, ["rev-parse", "--abbrev-ref", "HEAD"]);

  // Best-effort default branch discovery; may be null if no origin/HEAD.
  const originHead = await safeGit(cwd, ["symbolic-ref", "refs/remotes/origin/HEAD"]);
  const defaultBranch = originHead ? originHead.split("/").pop() ?? null : null;

  return { headSha, headRef, defaultBranch };
}

async function safeGit(cwd: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execa("git", args, { cwd });
    const s = stdout.trim();
    return s.length ? s : null;
  } catch {
    return null;
  }
}

