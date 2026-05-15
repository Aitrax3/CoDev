import path from "node:path";
import { execa } from "execa";

export type Commit = {
  sha: string;
  author: string;
  email: string;
  date: string; // ISO
  message: string;
};

export type FileChange = {
  sha: string;
  path: string;
  additions: number;
  deletions: number;
  status: string; // e.g. M/A/D/R...
  oldPath: string | null;
};

export type BehaviorAnalysis = {
  commits: Commit[];
  fileChanges: FileChange[];
  stats: {
    commitsTotal: number;
    filesTouchedTotal: number;
  };
  commitActivityByDay: Array<{ day: string; commits: number }>;
  topFilesByChurn: Array<{ path: string; churn: number; commits: number }>;
  churnByModule: Array<{ module: string; churn: number; commits: number }>;
  refactorWindows: Array<{
    startDay: string;
    endDay: string;
    commitCount: number;
    filesTouched: number;
    renames: number;
    reason: string;
  }>;
};

export async function analyzeBehavior(repoPath: string): Promise<BehaviorAnalysis> {
  const cwd = path.resolve(repoPath);

  const commits = await readCommits(cwd);
  const numstat = await readNumstat(cwd);
  const nameStatus = await readNameStatus(cwd);

  const changesBySha = new Map<string, Map<string, FileChange>>();

  // Seed with statuses (including renames)
  for (const row of nameStatus) {
    const map = changesBySha.get(row.sha) ?? new Map<string, FileChange>();
    changesBySha.set(row.sha, map);
    map.set(row.path, {
      sha: row.sha,
      path: row.path,
      additions: 0,
      deletions: 0,
      status: row.status,
      oldPath: row.oldPath
    });
  }

  // Add numstat
  for (const row of numstat) {
    const map = changesBySha.get(row.sha) ?? new Map<string, FileChange>();
    changesBySha.set(row.sha, map);
    const existing = map.get(row.path);
    map.set(row.path, {
      sha: row.sha,
      path: row.path,
      additions: row.additions,
      deletions: row.deletions,
      status: existing?.status ?? "M",
      oldPath: existing?.oldPath ?? null
    });
  }

  const fileChanges: FileChange[] = [];
  for (const [, map] of changesBySha) for (const [, change] of map) fileChanges.push(change);

  const commitActivityByDay = summarizeCommitActivity(commits);
  const { topFilesByChurn, churnByModule } = summarizeChurn(fileChanges);
  const refactorWindows = detectRefactorWindows(commits, fileChanges);

  return {
    commits,
    fileChanges,
    stats: { commitsTotal: commits.length, filesTouchedTotal: countUniqueFiles(fileChanges) },
    commitActivityByDay,
    topFilesByChurn,
    churnByModule,
    refactorWindows
  };
}

async function readCommits(cwd: string): Promise<Commit[]> {
  const format = "%H%x1f%an%x1f%ae%x1f%ad%x1f%s%x1e";
  const { stdout } = await execa("git", ["log", "--date=iso-strict", `--pretty=format:${format}`], { cwd });
  const records = stdout.split("\x1e").map((s) => s.trim()).filter(Boolean);
  const commits: Commit[] = [];
  for (const r of records) {
    const [sha, author, email, date, message] = r.split("\x1f");
    if (!sha || !author || !email || !date || message === undefined) continue;
    commits.push({ sha, author, email, date, message });
  }
  return commits;
}

async function readNumstat(cwd: string): Promise<Array<{ sha: string; path: string; additions: number; deletions: number }>> {
  const { stdout } = await execa("git", ["log", "--pretty=format:COMMIT:%H", "--numstat"], { cwd });
  return parseCommitBlocks(stdout, (sha, line) => {
    const parts = line.split("\t");
    if (parts.length !== 3) return null;
    const [a, d, filePath] = parts;
    const additions = a === "-" ? 0 : Number(a);
    const deletions = d === "-" ? 0 : Number(d);
    if (!filePath) return null;
    return { sha, path: filePath, additions: Number.isFinite(additions) ? additions : 0, deletions: Number.isFinite(deletions) ? deletions : 0 };
  });
}

async function readNameStatus(
  cwd: string
): Promise<Array<{ sha: string; path: string; status: string; oldPath: string | null }>> {
  const { stdout } = await execa("git", ["log", "--pretty=format:COMMIT:%H", "--name-status"], { cwd });
  return parseCommitBlocks(stdout, (sha, line) => {
    const parts = line.split("\t");
    if (parts.length < 2) return null;
    const status = parts[0] ?? "M";
    if (status.startsWith("R") && parts.length >= 3) {
      const oldPath = parts[1] ?? null;
      const newPath = parts[2] ?? null;
      if (!newPath) return null;
      return { sha, path: newPath, status, oldPath };
    }
    const filePath = parts[1] ?? null;
    if (!filePath) return null;
    return { sha, path: filePath, status, oldPath: null };
  });
}

function parseCommitBlocks<T>(stdout: string, parseLine: (sha: string, line: string) => T | null): T[] {
  const out: T[] = [];
  let currentSha: string | null = null;
  for (const rawLine of stdout.split("\n")) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    if (line.startsWith("COMMIT:")) {
      currentSha = line.slice("COMMIT:".length).trim();
      continue;
    }
    if (!currentSha) continue;
    const parsed = parseLine(currentSha, line);
    if (parsed) out.push(parsed);
  }
  return out;
}

function summarizeCommitActivity(commits: Commit[]): Array<{ day: string; commits: number }> {
  const byDay = new Map<string, number>();
  for (const c of commits) {
    const day = c.date.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  return [...byDay.entries()]
    .map(([day, count]) => ({ day, commits: count }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

function summarizeChurn(fileChanges: FileChange[]): {
  topFilesByChurn: Array<{ path: string; churn: number; commits: number }>;
  churnByModule: Array<{ module: string; churn: number; commits: number }>;
} {
  const perFile = new Map<string, { churn: number; commits: Set<string> }>();
  for (const fc of fileChanges) {
    const churn = fc.additions + fc.deletions;
    const prev = perFile.get(fc.path) ?? { churn: 0, commits: new Set() };
    prev.churn += churn;
    prev.commits.add(fc.sha);
    perFile.set(fc.path, prev);
  }

  const topFilesByChurn = [...perFile.entries()]
    .map(([p, v]) => ({ path: p, churn: v.churn, commits: v.commits.size }))
    .sort((a, b) => b.churn - a.churn || a.path.localeCompare(b.path))
    .slice(0, 50);

  const byModule = new Map<string, { churn: number; commits: Set<string> }>();
  for (const fc of fileChanges) {
    const churn = fc.additions + fc.deletions;
    const mod = moduleFromPath(fc.path);
    const prev = byModule.get(mod) ?? { churn: 0, commits: new Set() };
    prev.churn += churn;
    prev.commits.add(fc.sha);
    byModule.set(mod, prev);
  }

  const churnByModule = [...byModule.entries()]
    .map(([module, v]) => ({ module, churn: v.churn, commits: v.commits.size }))
    .sort((a, b) => b.churn - a.churn || a.module.localeCompare(b.module))
    .slice(0, 50);

  return { topFilesByChurn, churnByModule };
}

function detectRefactorWindows(commits: Commit[], fileChanges: FileChange[]): BehaviorAnalysis["refactorWindows"] {
  // Commit time series is newest-first; normalize oldest-first.
  const chronological = [...commits].sort((a, b) => a.date.localeCompare(b.date));
  const changesBySha = new Map<string, FileChange[]>();
  for (const fc of fileChanges) {
    const arr = changesBySha.get(fc.sha) ?? [];
    arr.push(fc);
    changesBySha.set(fc.sha, arr);
  }

  // Roll up into per-day buckets
  const days: string[] = [];
  const dayToCommits = new Map<string, string[]>();
  for (const c of chronological) {
    const day = c.date.slice(0, 10);
    if (!dayToCommits.has(day)) days.push(day);
    const arr = dayToCommits.get(day) ?? [];
    arr.push(c.sha);
    dayToCommits.set(day, arr);
  }
  days.sort();

  const windows: BehaviorAnalysis["refactorWindows"] = [];
  const windowDays = 7;
  for (let i = 0; i < days.length; i++) {
    const startIdx = Math.max(0, i - (windowDays - 1));
    const startDay = days[startIdx]!;
    const endDay = days[i]!;
    const shas: string[] = [];
    for (let j = startIdx; j <= i; j++) shas.push(...(dayToCommits.get(days[j]!) ?? []));

    const touched = new Set<string>();
    let renames = 0;
    for (const sha of shas) {
      for (const fc of changesBySha.get(sha) ?? []) {
        touched.add(fc.path);
        if (fc.status.startsWith("R")) renames++;
      }
    }

    const filesTouched = touched.size;
    const commitCount = shas.length;

    // Minimal heuristic thresholds
    const reasons: string[] = [];
    if (filesTouched >= 30) reasons.push("high file-touch volume");
    if (renames >= 5) reasons.push("rename burst");
    if (commitCount >= 12 && filesTouched >= 20) reasons.push("dense activity");
    if (!reasons.length) continue;

    // De-dupe overlapping windows by only keeping local maxima.
    const reason = reasons.join("; ");
    const last = windows[windows.length - 1];
    if (last && last.endDay >= startDay) {
      if (filesTouched > last.filesTouched) windows[windows.length - 1] = { startDay, endDay, commitCount, filesTouched, renames, reason };
      continue;
    }
    windows.push({ startDay, endDay, commitCount, filesTouched, renames, reason });
  }

  return windows.slice(-25);
}

function moduleFromPath(p: string): string {
  const parts = p.split("/").filter(Boolean);
  if (!parts.length) return "(root)";
  if (parts[0] === "src" && parts.length >= 2) return `src/${parts[1]}`;
  return parts[0]!;
}

function countUniqueFiles(fileChanges: FileChange[]): number {
  const s = new Set<string>();
  for (const fc of fileChanges) s.add(fc.path);
  return s.size;
}

