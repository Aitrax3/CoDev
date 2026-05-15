import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import fastifyOauth2 from "@fastify/oauth2";
import path from "node:path";
import fs from "node:fs/promises";
import { execa } from "execa";
import crypto from "node:crypto";
import {
  addRepo,
  clearDependencies,
  createDb,
  getRepo,
  getRepoCache,
  insertDependencies,
  listRepos,
  nowIso,
  setRepoCache,
  setRepoLastScanned,
  upsertCommits,
  upsertFileChanges,
  upsertOAuthSession,
  upsertRepoFiles
} from "@dil/db";
import { deleteOAuthSession, getOAuthSession, setOAuthAccessToken } from "@dil/db";
import { analyzeBehavior, analyzeReality, buildRepoSignature, compareSignatures, scanRepo } from "@dil/analysis";
import { loadConfig } from "./config.js";
import { getViewer, listRepos as listGitHubRepos, searchPullRequests } from "./github.js";

type AddRepoBody = { name: string; path: string };
type AnalyzeBody = { layers?: Array<"reality" | "behavior"> };

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: true,
  credentials: true
});
await app.register(cookie);

const config = await loadConfig();
const db = createDb({ path: config.dbPath });

app.get("/health", async () => ({ ok: true }));

const SESSION_COOKIE = "dil_session";

function getOrCreateSessionId(req: any, reply: any): string {
  const existing = req.cookies?.[SESSION_COOKIE];
  if (typeof existing === "string" && existing.length >= 10) return existing;
  const sid = crypto.randomUUID();
  reply.setCookie(SESSION_COOKIE, sid, {
    path: "/",
    httpOnly: true,
    sameSite: "lax"
  });
  return sid;
}

function requireOAuthAccessToken(req: any): string {
  const sid = req.cookies?.[SESSION_COOKIE];
  if (!sid) throw new Error("not authenticated");
  const sess = getOAuthSession(db, sid);
  const token = sess?.access_token;
  if (!token) throw new Error("not authenticated");
  return token;
}

function safeRepoDirName(fullName: string): string {
  // owner/repo -> owner__repo (avoid nested dirs and weird chars)
  return fullName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._/-]/g, "-")
    .replace(/\//g, "__");
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

function basicAuthExtraHeader(token: string): string {
  // GitHub HTTPS git uses Basic auth: username "x-access-token", password = token.
  const b64 = Buffer.from(`x-access-token:${token}`, "utf8").toString("base64");
  return `AUTHORIZATION: basic ${b64}`;
}

function sanitizeGitError(message: string, token: string): string {
  let out = message;
  if (token) out = out.split(token).join("[REDACTED_TOKEN]");
  // also redact potential basic auth header base64 (best-effort)
  const b64 = Buffer.from(`x-access-token:${token}`, "utf8").toString("base64");
  if (b64) out = out.split(b64).join("[REDACTED_B64]");
  return out;
}

if (config.github) {
  await app.register(fastifyOauth2, {
    name: "githubOAuth2",
    credentials: {
      client: {
        id: config.github.clientId,
        secret: config.github.clientSecret
      },
      auth: (fastifyOauth2 as any).GITHUB_CONFIGURATION
    },
    startRedirectPath: "/auth/github/start",
    callbackUri: config.github.callbackUrl,
    scope: ["read:user", "repo"]
  });

  // Ensure we have a session cookie before handing control to fastify-oauth2's redirect route.
  app.get("/auth/github", async (req: any, reply: any) => {
    const sid = getOrCreateSessionId(req, reply);
    // Ensure a session row exists for callback token storage.
    const state = crypto.randomBytes(16).toString("hex");
    upsertOAuthSession(db, { sessionId: sid, provider: "github", state, accessToken: null, nowIso: nowIso() });
    return reply.redirect("/auth/github/start");
  });

  app.get("/auth/github/callback", async (req: any, reply: any) => {
    const sid = getOrCreateSessionId(req, reply);
    const existingSession = getOAuthSession(db, sid);
    if (!existingSession) {
      // Be tolerant: cookie might not have persisted before the provider redirect.
      const state = typeof req.query?.state === "string" ? req.query.state : crypto.randomBytes(16).toString("hex");
      upsertOAuthSession(db, { sessionId: sid, provider: "github", state, accessToken: null, nowIso: nowIso() });
    }

    const token = await (app as any).githubOAuth2.getAccessTokenFromAuthorizationCodeFlow(req);
    const accessToken = token?.token?.access_token;
    if (!accessToken) return reply.code(400).send({ error: "missing access token" });

    setOAuthAccessToken(db, { sessionId: sid, accessToken, nowIso: nowIso() });
    return reply.redirect(`${config.webBase}/developer`);
  });

  app.post("/auth/logout", async (req: any, reply: any) => {
    const sid = req.cookies?.[SESSION_COOKIE];
    if (sid) deleteOAuthSession(db, sid);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.send({ ok: true });
  });

  app.get("/me", async (req, reply) => {
    try {
      const token = requireOAuthAccessToken(req);
      const user = await getViewer(token);
      return reply.send({ ok: true, user });
    } catch {
      return reply.code(401).send({ ok: false });
    }
  });

  app.get("/github/repos", async (req, reply) => {
    try {
      const token = requireOAuthAccessToken(req);
      const repos = await listGitHubRepos(token);
      return reply.send({ repos });
    } catch (e: any) {
      return reply.code(401).send({ error: e?.message ?? "not authenticated" });
    }
  });

  app.post<{ Body: { full_name: string; clone_url: string } }>("/github/clone", async (req, reply) => {
    const fullName = String(req.body?.full_name ?? "").trim();
    const cloneUrl = String(req.body?.clone_url ?? "").trim();
    if (!fullName || !cloneUrl) return reply.code(400).send({ error: "full_name and clone_url are required" });

    let token: string;
    try {
      token = requireOAuthAccessToken(req);
    } catch (e: any) {
      return reply.code(401).send({ error: e?.message ?? "not authenticated" });
    }

    const dirName = safeRepoDirName(fullName);
    const targetDir = path.join(config.repoStorePath, dirName);

    // If already cloned, skip clone step
    if (!(await pathExists(path.join(targetDir, ".git")))) {
      await fs.mkdir(config.repoStorePath, { recursive: true });
      // Use header-based auth without embedding token in URL.
      // GitHub requires Basic auth for HTTPS git (Bearer is rejected).
      try {
        await execa("git", ["-c", `http.extraheader=${basicAuthExtraHeader(token)}`, "clone", "--depth", "50", cloneUrl, targetDir], {
          cwd: config.repoStorePath
        });
      } catch (e: any) {
        const msg = sanitizeGitError(String(e?.message ?? "git clone failed"), token);
        return reply.code(502).send({ error: "git clone failed", message: msg });
      }
    }

    // Add as local repo (or return existing if already added)
    try {
      const row = addRepo(db, { name: fullName, path: targetDir });
      return reply.send({ ok: true, repo: row, clonedPath: targetDir });
    } catch (e: any) {
      if (String(e?.message ?? "").includes("UNIQUE")) {
        // Find existing row by path
        const existing = db.prepare(`SELECT id, name, path, added_at, last_scanned_at FROM repos WHERE path = ?`).get(targetDir) as any;
        return reply.send({ ok: true, repo: existing, clonedPath: targetDir, alreadyAdded: true });
      }
      throw e;
    }
  });
} else {
  app.get("/me", async (_req, reply) => reply.code(200).send({ ok: false, githubConfigured: false }));
}

app.post<{ Body: AddRepoBody }>("/repos", async (req, reply) => {
  const name = (req.body?.name ?? "").trim();
  const repoPath = (req.body?.path ?? "").trim();
  if (!name || !repoPath) return reply.code(400).send({ error: "name and path are required" });

  const resolved = path.resolve(repoPath);
  const okDir = await isDirectory(resolved);
  if (!okDir) return reply.code(400).send({ error: "path is not a directory", path: resolved });

  const isGit = await isGitRepo(resolved);
  if (!isGit) return reply.code(400).send({ error: "path is not a git repo", path: resolved });

  try {
    const row = addRepo(db, { name, path: resolved });
    return reply.send(row);
  } catch (e: any) {
    if (String(e?.message ?? "").includes("UNIQUE")) return reply.code(409).send({ error: "repo path already exists" });
    throw e;
  }
});

app.get("/repos", async () => {
  return listRepos(db);
});

app.post<{ Params: { id: string }; Body: AnalyzeBody }>("/repos/:id/analyze", async (req, reply) => {
  const repoId = Number(req.params.id);
  if (!Number.isFinite(repoId)) return reply.code(400).send({ error: "invalid repo id" });

  const repo = getRepo(db, repoId);
  if (!repo) return reply.code(404).send({ error: "repo not found" });

  const layers = (req.body?.layers?.length ? req.body.layers : ["reality", "behavior"]) as Array<"reality" | "behavior">;

  const scannedAt = nowIso();
  const scan = await scanRepo(repo.path);
  upsertRepoFiles(
    db,
    repoId,
    scan.files.map((f) => ({ path: f.path, ext: f.ext, bytes: f.bytes, isJsTs: f.isJsTs })),
    scannedAt
  );
  setRepoLastScanned(db, repoId, scannedAt);

  let realityJson: string | null = null;
  let behaviorJson: string | null = null;

  if (layers.includes("reality")) {
    const reality = await analyzeReality({ rootPath: scan.rootPath, files: scan.files.map((f) => ({ path: f.path, isJsTs: f.isJsTs })) });
    clearDependencies(db, repoId);
    insertDependencies(db, repoId, reality.edges.map((e) => ({ fromPath: e.fromPath, toPath: e.toPath, kind: e.kind })));
    realityJson = JSON.stringify(reality);
  }

  if (layers.includes("behavior")) {
    const behavior = await analyzeBehavior(scan.rootPath);
    upsertCommits(db, repoId, behavior.commits);
    upsertFileChanges(db, repoId, behavior.fileChanges);
    behaviorJson = JSON.stringify(behavior);
  }

  setRepoCache(db, repoId, { realityJson, behaviorJson, updatedAtIso: scannedAt });

  return reply.send({ ok: true, repoId, scannedAt, layers });
});

app.get<{ Params: { id: string } }>("/repos/:id/reality", async (req, reply) => {
  const repoId = Number(req.params.id);
  const repo = getRepo(db, repoId);
  if (!repo) return reply.code(404).send({ error: "repo not found" });
  const cache = getRepoCache(db, repoId);
  if (!cache?.reality_json) return reply.code(404).send({ error: "no reality analysis cached; run /analyze first" });
  return reply.send(JSON.parse(cache.reality_json));
});

app.get<{ Params: { id: string } }>("/repos/:id/developer", async (req, reply) => {
  const repoId = Number(req.params.id);
  const repo = getRepo(db, repoId);
  if (!repo) return reply.code(404).send({ error: "repo not found" });
  const cache = getRepoCache(db, repoId);
  if (!cache?.behavior_json) return reply.code(404).send({ error: "no behavior analysis cached; run /analyze first" });
  return reply.send(JSON.parse(cache.behavior_json));
});

app.get<{ Params: { id: string } }>("/repos/:id/file-summary", async (req, reply) => {
  const repoId = Number(req.params.id);
  const repo = getRepo(db, repoId);
  if (!repo) return reply.code(404).send({ error: "repo not found" });
  const summary = await buildRepoFileSummary(repoId, repo.path);
  return reply.send(summary);
});

app.get<{ Querystring: { repoIds?: string } }>("/intelligence/compare", async (req, reply) => {
  const repoIds = (req.query.repoIds ?? "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  if (repoIds.length < 2) return reply.code(400).send({ error: "repoIds must include at least 2 repo ids" });

  const repos = repoIds.map((id) => ({ id, repo: getRepo(db, id), cache: getRepoCache(db, id) })).filter((x) => x.repo);
  if (repos.length < 2) return reply.code(404).send({ error: "not enough repos found" });

  const signatures = repos.map(({ id, cache }) => {
    const fileRows = db
      .prepare(`SELECT path, ext FROM repo_files WHERE repo_id = ?`)
      .all(id) as Array<{ path: string; ext: string }>;
    const extCounts: Record<string, number> = {};
    for (const r of fileRows) extCounts[r.ext] = (extCounts[r.ext] ?? 0) + 1;

    const hotFiles = (() => {
      try {
        const behavior = cache?.behavior_json ? (JSON.parse(cache.behavior_json) as any) : null;
        const top = behavior?.topFilesByChurn ?? [];
        return top.map((x: any) => ({ path: String(x.path ?? "") })).filter((x: any) => x.path);
      } catch {
        return [];
      }
    })();

    return buildRepoSignature({
      repoId: id,
      filePaths: fileRows.map((r) => r.path),
      extCounts,
      hotFiles
    });
  });

  const comparisons = [];
  for (let i = 0; i < signatures.length; i++) {
    for (let j = i + 1; j < signatures.length; j++) comparisons.push(compareSignatures(signatures[i]!, signatures[j]!));
  }

  const sharedHotBasenames = intersectionAll(signatures.map((s) => s.hotBasenames));
  const sharedPathTokens = intersectionAll(signatures.map((s) => s.pathTokens));

  return reply.send({
    repoIds: signatures.map((s) => s.repoId),
    comparisons: comparisons.sort((a, b) => b.similarity - a.similarity),
    sharedPatterns: {
      hotBasenames: [...sharedHotBasenames].sort().slice(0, 50),
      pathTokens: [...sharedPathTokens].sort().slice(0, 50)
    }
  });
});

app.post<{ Body: { repoId?: number; query?: string } }>("/problems/search", async (req, reply) => {
  const query = String(req.body?.query ?? "").trim();
  if (query.length < 3) return reply.code(400).send({ error: "query must be at least 3 characters" });

  const token = requireOAuthAccessToken(req);
  const allRepos = listRepos(db).filter((repo) => typeof repo.name === "string" && repo.name.includes("/"));
  if (!allRepos.length) return reply.code(400).send({ error: "no GitHub-style cloned repos available for search" });

  const requestedRepoId = Number(req.body?.repoId ?? NaN);
  const searchRepos = Number.isFinite(requestedRepoId)
    ? allRepos.filter((repo) => repo.id === requestedRepoId)
    : allRepos;

  if (!searchRepos.length) return reply.code(404).send({ error: "selected repo not found or not a GitHub repo" });

  const results = [] as Array<{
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

  let totalMatches = 0;

  for (const repo of searchRepos) {
    const prs = await searchPullRequests(token, repo.name, query);
    if (!prs.length) continue;
    const matches = prs.map((pr) => ({
      title: pr.title,
      url: pr.html_url,
      state: pr.state,
      number: pr.number,
      summary: pr.title,
      author: pr.user.login,
      createdAt: pr.created_at,
      bodySnippet: pr.body ? pr.body.slice(0, 240).replace(/\s+/g, " ").trim() : "No description available."
    }));
    results.push({ repoId: repo.id, repoName: repo.name, matches });
    totalMatches += matches.length;
  }

  return reply.send({ query, totalMatches, results });
});

await app.listen({ port: config.port, host: config.host });

async function isDirectory(p: string): Promise<boolean> {
  try {
    const st = await fs.stat(p);
    return st.isDirectory();
  } catch {
    return false;
  }
}

async function isGitRepo(cwd: string): Promise<boolean> {
  try {
    const { stdout } = await execa("git", ["rev-parse", "--is-inside-work-tree"], { cwd });
    return stdout.trim() === "true";
  } catch {
    return false;
  }
}

function intersectionAll(sets: Array<Set<string>>): Set<string> {
  if (!sets.length) return new Set();
  const [first, ...rest] = sets;
  const out = new Set<string>();
  for (const x of first!) {
    if (rest.every((s) => s.has(x))) out.add(x);
  }
  return out;
}

async function buildRepoFileSummary(repoId: number, repoPath: string) {
  let rows = db
    .prepare(`SELECT ext, COUNT(*) as file_count, SUM(bytes) as total_bytes FROM repo_files WHERE repo_id = ? GROUP BY ext`)
    .all(repoId) as Array<{ ext: string; file_count: number; total_bytes: number }>;

  if (!rows.length) {
    const scan = await scanRepo(repoPath);
    const scannedAt = nowIso();
    upsertRepoFiles(
      db,
      repoId,
      scan.files.map((f) => ({ path: f.path, ext: f.ext, bytes: f.bytes, isJsTs: f.isJsTs })),
      scannedAt
    );
    setRepoLastScanned(db, repoId, scannedAt);
    rows = db
      .prepare(`SELECT ext, COUNT(*) as file_count, SUM(bytes) as total_bytes FROM repo_files WHERE repo_id = ? GROUP BY ext`)
      .all(repoId) as Array<{ ext: string; file_count: number; total_bytes: number }>;
  }

  const byExt = rows
    .map((row) => ({
      ext: row.ext || "(none)",
      fileCount: Number(row.file_count ?? 0),
      totalBytes: Number(row.total_bytes ?? 0)
    }))
    .sort((a, b) => b.fileCount - a.fileCount || a.ext.localeCompare(b.ext));
  const totalFiles = byExt.reduce((sum, row) => sum + row.fileCount, 0);
  const totalBytes = byExt.reduce((sum, row) => sum + row.totalBytes, 0);
  return { repoId, totalFiles, totalBytes, byExt };
}

function extractTokens(query: string): string[] {
  return Array.from(
    new Set(
      (query.toLowerCase().match(/[a-z0-9äöüß_]+/g) ?? []).filter((token) => token.length > 2)
    )
  );
}

function findTokenMatches(content: string, tokens: string[], maxMatches = 1) {
  const lines = content.split(/\r?\n/);
  const matches: Array<{ lineNumber: number; line: string; excerpt: string; score: number }> = [];
  const lowerTokens = tokens.map((token) => token.toLowerCase());

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]!;
    const lowerLine = line.toLowerCase();
    let score = 0;
    let firstPos = Number.POSITIVE_INFINITY;
    let lastPos = -1;

    for (const token of lowerTokens) {
      const pos = lowerLine.indexOf(token);
      if (pos >= 0) {
        score += 1;
        firstPos = Math.min(firstPos, pos);
        lastPos = Math.max(lastPos, pos + token.length);
      }
    }

    if (score === 0) continue;
    const proximityBonus = lastPos > firstPos ? Math.max(0, 40 - (lastPos - firstPos)) : 40;
    const lineScore = score * 100 + proximityBonus;
    const excerptStart = Math.max(0, firstPos - 80);
    const excerptEnd = Math.min(line.length, firstPos + 120);
    const excerpt = line.slice(excerptStart, excerptEnd).replace(/\s+/g, " ").trim();

    matches.push({ lineNumber: idx + 1, line: line.trim(), excerpt, score: lineScore });
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, maxMatches);
}

async function safeReadText(fullPath: string): Promise<string | null> {
  try {
    return await fs.readFile(fullPath, "utf8");
  } catch {
    return null;
  }
}
