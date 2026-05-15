export type RepoSignature = {
  repoId: number;
  pathTokens: Set<string>;
  extCounts: Record<string, number>;
  hotBasenames: Set<string>;
};

export type RepoSummaryForSignature = {
  repoId: number;
  filePaths: string[];
  extCounts: Record<string, number>;
  hotFiles: Array<{ path: string }>;
};

export function buildRepoSignature(input: RepoSummaryForSignature): RepoSignature {
  const pathTokens = new Set<string>();
  for (const p of input.filePaths) {
    for (const t of tokenizePath(p)) pathTokens.add(t);
  }

  const hotBasenames = new Set<string>();
  for (const f of input.hotFiles.slice(0, 50)) {
    const base = f.path.split("/").pop();
    if (base) hotBasenames.add(base);
  }

  return {
    repoId: input.repoId,
    pathTokens,
    extCounts: input.extCounts,
    hotBasenames
  };
}

export type RepoComparison = {
  aRepoId: number;
  bRepoId: number;
  similarity: number; // 0..1
  components: {
    pathTokenJaccard: number;
    extDistribution: number; // 0..1 where 1 is identical
    hotBasenameOverlap: number;
  };
};

export function compareSignatures(a: RepoSignature, b: RepoSignature): RepoComparison {
  const pathTokenJaccard = jaccard(a.pathTokens, b.pathTokens);
  const extDistribution = 1 - l1Distance(normalizeCounts(a.extCounts), normalizeCounts(b.extCounts)) / 2;
  const hotBasenameOverlap = jaccard(a.hotBasenames, b.hotBasenames);

  // Simple weighted blend
  const similarity = clamp01(0.5 * pathTokenJaccard + 0.3 * extDistribution + 0.2 * hotBasenameOverlap);

  return {
    aRepoId: a.repoId,
    bRepoId: b.repoId,
    similarity,
    components: { pathTokenJaccard, extDistribution, hotBasenameOverlap }
  };
}

function tokenizePath(p: string): string[] {
  const parts = p.split("/").filter(Boolean);
  const tokens: string[] = [];
  for (const part of parts) {
    const cleaned = part.replace(/\.[a-z0-9]+$/i, "");
    for (const t of cleaned.split(/[_\\-]/g)) {
      const s = t.toLowerCase();
      if (!s || s.length < 2) continue;
      tokens.push(s);
    }
  }
  return tokens;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size && !b.size) return 1;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

function normalizeCounts(counts: Record<string, number>): Record<string, number> {
  const total = Object.values(counts).reduce((s, n) => s + n, 0) || 1;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts)) out[k] = v / total;
  return out;
}

function l1Distance(a: Record<string, number>, b: Record<string, number>): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let sum = 0;
  for (const k of keys) sum += Math.abs((a[k] ?? 0) - (b[k] ?? 0));
  return sum;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

