import React from "react";
import { api, type Repo } from "../api.js";
import { Button, ErrorBox, Section, Select, Table } from "../components.js";
import { BarChart } from "../charts.js";

export default function ProjectView() {
  const [repos, setRepos] = React.useState<Repo[]>([]);
  const [selectedRepoId, setSelectedRepoId] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [reality, setReality] = React.useState<any>(null);
  const [problemQuery, setProblemQuery] = React.useState("");
  const [searchRepoId, setSearchRepoId] = React.useState<number | null>(null);
  const [problemResult, setProblemResult] = React.useState<any>(null);
  const [problemLoading, setProblemLoading] = React.useState(false);
  const [problemError, setProblemError] = React.useState<unknown>(null);

  async function refresh() {
    setError(null);
    const list = await api.listRepos();
    setRepos(list);
    if (selectedRepoId == null && list.length) setSelectedRepoId(list[0]!.id);
  }

  React.useEffect(() => {
    refresh().catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function searchProblems() {
    const query = problemQuery.trim();
    if (!query) return;
    setProblemLoading(true);
    setProblemError(null);
    try {
      const data = await api.searchProblems(searchRepoId, query);
      setProblemResult(data);
    } catch (e) {
      setProblemError(e);
    } finally {
      setProblemLoading(false);
    }
  }

  async function runReality() {
    if (selectedRepoId == null) return;
    setLoading(true);
    setError(null);
    try {
      await api.analyzeRepo(selectedRepoId, ["reality"]);
      const r = await api.getReality(selectedRepoId);
      setReality(r);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  async function loadReality() {
    if (selectedRepoId == null) return;
    setLoading(true);
    setError(null);
    try {
      const r = await api.getReality(selectedRepoId);
      setReality(r);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  const selected = repos.find((r) => r.id === selectedRepoId) ?? null;
  const entrypoints = (reality?.stats?.entrypoints ?? []) as string[];
  const hasEntrypoints = entrypoints.length > 0;
  const entrypointPreview = entrypoints.slice(0, 6);
  const entrypointOverflow = Math.max(0, entrypoints.length - entrypointPreview.length);
  const coreFiles = (reality?.coreFiles ?? []) as Array<{ path: string; indegree: number }>;
  const unusedFiles = (reality?.unusedFiles ?? []) as string[];
  const isolatedModules = (reality?.isolatedModules ?? []) as string[];

  return (
    <div className="projectShell">
      <div className="projectTop">
        <div>
          <div className="h1">Project reality check</div>
          <div className="muted">Inspect your cloned repositories, run the reality layer, and find relevant code patterns across the entire project.</div>
        </div>

        <div className="projectActions">
          <div className="projectSelectGroup">
            <div style={{ fontWeight: 700, minWidth: 70 }}>Repo</div>
            <Select value={selectedRepoId ?? ""} onChange={(e) => setSelectedRepoId(Number(e.target.value))}>
              {repos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.id})
                </option>
              ))}
              {!repos.length ? <option value="">No repos yet</option> : null}
            </Select>
          </div>

          <div className="projectButtonGroup">
            <Button disabled={loading || selectedRepoId == null} onClick={runReality}>
              Run reality analysis
            </Button>
            <Button disabled={loading || selectedRepoId == null} onClick={loadReality}>
              Load cached reality
            </Button>
          </div>
        </div>
      </div>

      {selected ? (
        <div className="projectPanelDetails">
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }}>
            <div>
              <div style={{ color: "var(--textStrong)", fontWeight: 600 }}>Path</div>
              <div style={{ color: "var(--muted)", fontSize: 13 }}>{selected.path}</div>
            </div>
            <div>
              <div style={{ color: "var(--textStrong)", fontWeight: 600 }}>Last scanned</div>
              <div style={{ color: "var(--muted)", fontSize: 13 }}>{selected.last_scanned_at ?? "—"}</div>
            </div>
          </div>
        </div>
      ) : null}

      <Section title="Repository sources">
        <div style={{ color: "var(--muted)", fontSize: 13 }}>
          Repositories are managed via GitHub in the Developer view.
        </div>
      </Section>

      {error ? (
        <div style={{ marginTop: 12 }}>
          <ErrorBox error={error} />
        </div>
      ) : null}

      <Section title="GitHub request search">
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "grid", gap: 8, maxWidth: 520 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ fontWeight: 700 }}>Repo</div>
              <Select value={searchRepoId ?? ""} onChange={(e) => setSearchRepoId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">All cloned repos</option>
              {repos.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.id})
                </option>
              ))}
            </Select>
            </div>
            <div style={{ color: "var(--muted)", fontSize: 13 }}>
              Search GitHub pull requests for the selected cloned repo and show the top 3 relevant request titles and summaries.
            </div>
          </div>
          <textarea
            value={problemQuery}
            onChange={(e) => setProblemQuery(e.target.value)}
            placeholder='Beschreibe das Problem, z.B. "css glossy glass-style buttons"'
            style={{
              width: "100%",
              minHeight: 120,
              padding: "14px 16px",
              borderRadius: 16,
              border: "1px solid rgba(255,255,255,0.16)",
              background: "rgba(255,255,255,0.05)",
              color: "var(--text)",
              resize: "vertical",
              fontSize: 14,
              lineHeight: 1.6
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button disabled={problemLoading || !problemQuery.trim()} onClick={searchProblems}>
              Search GitHub requests
            </Button>
          </div>
        </div>
        {problemError ? (
          <div style={{ marginTop: 10 }}>
            <ErrorBox error={problemError} />
          </div>
        ) : null}
        {problemResult ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 12 }}>
              Matches found: {problemResult.totalMatches}
            </div>
            {problemResult.results?.length ? (
              <div className="problemResults">
                {problemResult.results.map((repo: any) => (
                  <div key={repo.repoId} className="problemRepo">
                    <div className="problemRepoHeader">
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 16 }}>{repo.repoName}</div>
                        <div style={{ color: "var(--muted)", fontSize: 12 }}>Repo ID: {repo.repoId}</div>
                      </div>
                      <div style={{ color: "var(--muted)", fontSize: 12 }}>
                        Top {Math.min(repo.matches.length, 5)} results
                      </div>
                    </div>
                    <div className="problemRepoMatches">
                      {repo.matches.slice(0, 5).map((match: any, idx: number) => (
                        <div key={`${repo.repoId}-${idx}`} className="problemMatch">
                          <div className="problemMatchMeta">
                            <span style={{ fontWeight: 700 }}>{match.title}</span>
                            <span style={{ color: "var(--muted)", fontSize: 12 }}>
                              PR #{match.number} · {match.state}
                            </span>
                          </div>
                          <div className="problemMatchContext">
                            {match.bodySnippet || match.summary}
                          </div>
                          <pre className="problemCodeBlock">
                            <code>{match.summary}</code>
                          </pre>
                          <div className="problemActionRow">
                            <a
                              href={match.url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btnPrimary"
                              style={{ textDecoration: "none" }}
                            >
                              Open PR
                            </a>
                            <button
                              type="button"
                              className="btn"
                              onClick={() => {
                                navigator.clipboard.writeText(match.url);
                              }}
                            >
                              Copy link
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: "var(--muted)" }}>No matches found for this query.</div>
            )}
          </div>
        ) : null}
      </Section>

      {reality ? (
        <>
          <Section title="Reality summary">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
              <div className="stat">
                <div className="statNum">{reality.stats?.jsTsFileCount ?? 0}</div>
                <div className="statLbl">JS/TS files</div>
              </div>
              <div className="stat">
                <div className="statNum">{reality.stats?.edgeCount ?? 0}</div>
                <div className="statLbl">Dependency edges</div>
              </div>
              <div className="stat">
                <div className="statNum">{entrypoints.length}</div>
                <div className="statLbl">Entrypoints inferred</div>
              </div>
              <div className="stat">
                <div className="statNum">{unusedFiles.length}</div>
                <div className="statLbl">Unused files</div>
              </div>
              <div className="stat">
                <div className="statNum">{isolatedModules.length}</div>
                <div className="statLbl">Isolated modules</div>
              </div>
            </div>
            {hasEntrypoints ? (
              <div style={{ marginTop: 8, color: "var(--muted)", fontSize: 12 }}>
                Entrypoints inferred: {entrypointPreview.map((p) => (
                  <code key={p} style={{ marginRight: 6 }}>
                    {p}
                  </code>
                ))}
                {entrypointOverflow ? <span>+{entrypointOverflow} more</span> : null}
              </div>
            ) : (
              <div style={{ marginTop: 8, color: "var(--muted)", fontSize: 12 }}>
                No entrypoints inferred, so unused-file detection was skipped.
              </div>
            )}
          </Section>

          <Section title="Core dependency hubs">
            <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 8 }}>
              Files imported by many others (high in-degree). These are the most central dependencies.
            </div>
            {coreFiles.length ? (
              <BarChart width={820} height={240} items={coreFiles.map((r) => ({ label: String(r.path), value: Number(r.indegree ?? 0) }))} />
            ) : (
              <div style={{ color: "var(--muted)" }}>No dependency hub data available yet.</div>
            )}
            <div style={{ marginTop: 8 }}>
              <Table columns={["File", "In-degree"]} rows={coreFiles.map((r) => [<code key={r.path}>{r.path}</code>, String(r.indegree)])} />
            </div>
          </Section>

          <Section title="Unused files (from entrypoints)">
            <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 8 }}>
              Files not reachable from inferred entrypoints.
            </div>
            {hasEntrypoints ? (
              <Table columns={["File"]} rows={unusedFiles.map((p) => [<code key={p}>{p}</code>])} />
            ) : (
              <div style={{ color: "var(--muted)" }}>No entrypoints detected, so there is no unused-file list.</div>
            )}
          </Section>

          <Section title="Isolated modules">
            <div style={{ color: "var(--muted)", fontSize: 12, marginBottom: 8 }}>
              Files with zero in-degree and zero out-degree.
            </div>
            <Table columns={["File"]} rows={isolatedModules.map((p) => [<code key={p}>{p}</code>])} />
          </Section>
        </>
      ) : null}
    </div>
  );
}
