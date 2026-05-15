import type { SqliteDb } from "./index.js";
import { nowIso } from "./index.js";

export type RepoRow = {
  id: number;
  name: string;
  path: string;
  added_at: string;
  last_scanned_at: string | null;
};

export function addRepo(db: SqliteDb, input: { name: string; path: string }): RepoRow {
  const stmt = db.prepare(
    `INSERT INTO repos (name, path, added_at, last_scanned_at)
     VALUES (@name, @path, @added_at, NULL)
     RETURNING id, name, path, added_at, last_scanned_at`
  );
  return stmt.get({ name: input.name, path: input.path, added_at: nowIso() }) as RepoRow;
}

export function listRepos(db: SqliteDb): RepoRow[] {
  return db
    .prepare(`SELECT id, name, path, added_at, last_scanned_at FROM repos ORDER BY id DESC`)
    .all() as RepoRow[];
}

export function getRepo(db: SqliteDb, repoId: number): RepoRow | null {
  const row = db
    .prepare(`SELECT id, name, path, added_at, last_scanned_at FROM repos WHERE id = ?`)
    .get(repoId) as RepoRow | undefined;
  return row ?? null;
}

export function setRepoLastScanned(db: SqliteDb, repoId: number, atIso: string): void {
  db.prepare(`UPDATE repos SET last_scanned_at = ? WHERE id = ?`).run(atIso, repoId);
}

export type RepoFileRow = {
  repo_id: number;
  path: string;
  ext: string;
  bytes: number;
  is_js_ts: number;
  last_seen_at: string;
};

export function upsertRepoFiles(
  db: SqliteDb,
  repoId: number,
  files: Array<{ path: string; ext: string; bytes: number; isJsTs: boolean }>,
  seenAtIso: string
): void {
  const insert = db.prepare(
    `INSERT INTO repo_files (repo_id, path, ext, bytes, is_js_ts, last_seen_at)
     VALUES (@repo_id, @path, @ext, @bytes, @is_js_ts, @last_seen_at)
     ON CONFLICT(repo_id, path) DO UPDATE SET
       ext=excluded.ext,
       bytes=excluded.bytes,
       is_js_ts=excluded.is_js_ts,
       last_seen_at=excluded.last_seen_at`
  );
  const tx = db.transaction(() => {
    for (const f of files) {
      insert.run({
        repo_id: repoId,
        path: f.path,
        ext: f.ext,
        bytes: f.bytes,
        is_js_ts: f.isJsTs ? 1 : 0,
        last_seen_at: seenAtIso
      });
    }
  });
  tx();
}

export function clearDependencies(db: SqliteDb, repoId: number): void {
  db.prepare(`DELETE FROM dependencies WHERE repo_id = ?`).run(repoId);
}

export function insertDependencies(
  db: SqliteDb,
  repoId: number,
  edges: Array<{ fromPath: string; toPath: string; kind: string }>
): void {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO dependencies (repo_id, from_path, to_path, kind)
     VALUES (@repo_id, @from_path, @to_path, @kind)`
  );
  const tx = db.transaction(() => {
    for (const e of edges) {
      insert.run({ repo_id: repoId, from_path: e.fromPath, to_path: e.toPath, kind: e.kind });
    }
  });
  tx();
}

export function upsertCommits(db: SqliteDb, repoId: number, commits: Array<{ sha: string; author: string; email: string; date: string; message: string }>): void {
  const insert = db.prepare(
    `INSERT INTO commits (repo_id, sha, author, email, date, message)
     VALUES (@repo_id, @sha, @author, @email, @date, @message)
     ON CONFLICT(repo_id, sha) DO UPDATE SET
       author=excluded.author,
       email=excluded.email,
       date=excluded.date,
       message=excluded.message`
  );
  const tx = db.transaction(() => {
    for (const c of commits) insert.run({ repo_id: repoId, ...c });
  });
  tx();
}

export function upsertFileChanges(
  db: SqliteDb,
  repoId: number,
  fileChanges: Array<{ sha: string; path: string; additions: number; deletions: number; status: string; oldPath: string | null }>
): void {
  const insert = db.prepare(
    `INSERT INTO file_changes (repo_id, sha, path, additions, deletions, status, old_path)
     VALUES (@repo_id, @sha, @path, @additions, @deletions, @status, @old_path)
     ON CONFLICT(repo_id, sha, path) DO UPDATE SET
       additions=excluded.additions,
       deletions=excluded.deletions,
       status=excluded.status,
       old_path=excluded.old_path`
  );
  const tx = db.transaction(() => {
    for (const fc of fileChanges) {
      insert.run({
        repo_id: repoId,
        sha: fc.sha,
        path: fc.path,
        additions: fc.additions,
        deletions: fc.deletions,
        status: fc.status,
        old_path: fc.oldPath
      });
    }
  });
  tx();
}

export function setRepoCache(db: SqliteDb, repoId: number, input: { realityJson: string | null; behaviorJson: string | null; updatedAtIso: string }): void {
  db.prepare(
    `INSERT INTO repo_analysis_cache (repo_id, reality_json, behavior_json, updated_at)
     VALUES (@repo_id, @reality_json, @behavior_json, @updated_at)
     ON CONFLICT(repo_id) DO UPDATE SET
       reality_json=excluded.reality_json,
       behavior_json=excluded.behavior_json,
       updated_at=excluded.updated_at`
  ).run({
    repo_id: repoId,
    reality_json: input.realityJson,
    behavior_json: input.behaviorJson,
    updated_at: input.updatedAtIso
  });
}

export function getRepoCache(db: SqliteDb, repoId: number): { reality_json: string | null; behavior_json: string | null; updated_at: string } | null {
  const row = db.prepare(`SELECT reality_json, behavior_json, updated_at FROM repo_analysis_cache WHERE repo_id = ?`).get(repoId) as any;
  return row ?? null;
}

export type OAuthSessionRow = {
  session_id: string;
  provider: string;
  state: string;
  access_token: string | null;
  created_at: string;
  updated_at: string;
};

export function upsertOAuthSession(db: SqliteDb, input: { sessionId: string; provider: string; state: string; accessToken: string | null; nowIso: string }): void {
  db.prepare(
    `INSERT INTO oauth_sessions (session_id, provider, state, access_token, created_at, updated_at)
     VALUES (@session_id, @provider, @state, @access_token, @created_at, @updated_at)
     ON CONFLICT(session_id) DO UPDATE SET
       state=excluded.state,
       access_token=excluded.access_token,
       updated_at=excluded.updated_at`
  ).run({
    session_id: input.sessionId,
    provider: input.provider,
    state: input.state,
    access_token: input.accessToken,
    created_at: input.nowIso,
    updated_at: input.nowIso
  });
}

export function getOAuthSession(db: SqliteDb, sessionId: string): OAuthSessionRow | null {
  const row = db
    .prepare(`SELECT session_id, provider, state, access_token, created_at, updated_at FROM oauth_sessions WHERE session_id = ?`)
    .get(sessionId) as OAuthSessionRow | undefined;
  return row ?? null;
}

export function setOAuthAccessToken(db: SqliteDb, input: { sessionId: string; accessToken: string; nowIso: string }): void {
  db.prepare(`UPDATE oauth_sessions SET access_token = ?, updated_at = ? WHERE session_id = ?`).run(input.accessToken, input.nowIso, input.sessionId);
}

export function deleteOAuthSession(db: SqliteDb, sessionId: string): void {
  db.prepare(`DELETE FROM oauth_sessions WHERE session_id = ?`).run(sessionId);
}
