export type Repo = {
  id: number;
  name: string;
  path: string;
  added_at: string;
  last_scanned_at: string | null;
};

export type CompareResult = {
  repoIds: number[];
  comparisons: Array<{
    aRepoId: number;
    bRepoId: number;
    similarity: number;
    components: { pathTokenJaccard: number; extDistribution: number; hotBasenameOverlap: number };
  }>;
  sharedPatterns: { hotBasenames: string[]; pathTokens: string[] };
};

export type RepoFileSummary = {
  repoId: number;
  totalFiles: number;
  totalBytes: number;
  byExt: Array<{ ext: string; fileCount: number; totalBytes: number }>;
};

export type ProblemSearchResult = {
  query: string;
  totalMatches: number;
  results: Array<{
    repoId: number;
    repoName: string;
    matches: Array<{
      title: string;
      url: string;
      state: string;
      number: number;
      summary: string;
      author: string;
      createdAt: string;
      bodySnippet: string;
    }>;
  }>;
};

function apiBase(): string {
  return (import.meta as any).env?.VITE_API_BASE ?? "http://127.0.0.1:8787";
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    credentials: "include",
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return (await res.json()) as T;
}

export const api = {
  listRepos(): Promise<Repo[]> {
    return requestJson("/repos");
  },
  addRepo(input: { name: string; path: string }): Promise<Repo> {
    return requestJson("/repos", { method: "POST", body: JSON.stringify(input) });
  },
  analyzeRepo(repoId: number, layers?: Array<"reality" | "behavior">): Promise<{ ok: true }> {
    return requestJson(`/repos/${repoId}/analyze`, { method: "POST", body: JSON.stringify({ layers }) });
  },
  getReality(repoId: number): Promise<any> {
    return requestJson(`/repos/${repoId}/reality`);
  },
  getDeveloper(repoId: number): Promise<any> {
    return requestJson(`/repos/${repoId}/developer`);
  },
  compare(repoIds: number[]): Promise<CompareResult> {
    return requestJson(`/intelligence/compare?repoIds=${repoIds.join(",")}`);
  },
  getRepoFileSummary(repoId: number): Promise<RepoFileSummary> {
    return requestJson(`/repos/${repoId}/file-summary`);
  },
  searchProblems(repoId: number | null, query: string): Promise<ProblemSearchResult> {
    return requestJson(`/problems/search`, { method: "POST", body: JSON.stringify({ repoId, query }) });
  },
  me(): Promise<{ ok: boolean; user?: any; githubConfigured?: boolean }> {
    return requestJson(`/me`, { method: "GET" });
  },
  githubRepos(): Promise<{ repos: Array<any> }> {
    return requestJson(`/github/repos`, { method: "GET" });
  },
  githubClone(full_name: string, clone_url: string): Promise<{ ok: true; repo: Repo; clonedPath: string; alreadyAdded?: boolean }> {
    return requestJson(`/github/clone`, { method: "POST", body: JSON.stringify({ full_name, clone_url }) });
  },
  githubLoginUrl(): string {
    return `${apiBase()}/auth/github`;
  },
  logout(): Promise<{ ok: true }> {
    return requestJson(`/auth/logout`, { method: "POST", body: "{}" });
  }
};
