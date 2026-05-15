import React from "react";
import { api, type Repo } from "../api.js";
import { Button, ErrorBox, Section, Select, Table } from "../components.js";
import { BarChart, PieChart, Sparkline } from "../charts.js";

export default function DeveloperView() {
  const [repos, setRepos] = React.useState<Repo[]>([]);
  const [selectedRepoId, setSelectedRepoId] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [dev, setDev] = React.useState<any>(null);
  const [fileSummary, setFileSummary] = React.useState<any>(null);
  const [summaryLoading, setSummaryLoading] = React.useState(false);
  const [summaryError, setSummaryError] = React.useState<unknown>(null);
  const [me, setMe] = React.useState<any>(null);
  const [ghRepos, setGhRepos] = React.useState<any[] | null>(null);
  const [lastClone, setLastClone] = React.useState<{ repoId: number; path: string } | null>(null);
  const [ghQuery, setGhQuery] = React.useState("");
  const [ghSelected, setGhSelected] = React.useState<Record<string, boolean>>({});

  async function refresh() {
    setError(null);
    const list = await api.listRepos();
    setRepos(list);
    if (selectedRepoId == null && list.length) setSelectedRepoId(list[0]!.id);
    try {
      const who = await api.me();
      setMe(who);
    } catch {
      setMe(null);
    }
  }

  React.useEffect(() => {
    refresh().catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runBehavior() {
    if (selectedRepoId == null) return;
    setLoading(true);
    setError(null);
    try {
      await api.analyzeRepo(selectedRepoId, ["behavior"]);
      const data = await api.getDeveloper(selectedRepoId);
      setDev(data);
      await loadFileSummary(selectedRepoId);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  async function loadBehavior() {
    if (selectedRepoId == null) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDeveloper(selectedRepoId);
      setDev(data);
      await loadFileSummary(selectedRepoId);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  async function loadFileSummary(repoId: number) {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const summary = await api.getRepoFileSummary(repoId);
      setFileSummary(summary);
    } catch (e) {
      setSummaryError(e);
      setFileSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }

  React.useEffect(() => {
    if (selectedRepoId == null) return;
    loadFileSummary(selectedRepoId).catch(setSummaryError);
  }, [selectedRepoId]);

  const activity = (dev?.commitActivityByDay ?? []) as Array<{ day: string; commits: number }>;
  const last30 = activity.slice(-30);
  const last30Points = last30.map((x) => x.commits);
  const hasActivity = last30Points.length > 0;
  const churnByModule = (dev?.churnByModule ?? []) as Array<{ module: string; churn: number }>;
  const hasChurnByModule = churnByModule.length > 0;
  const pieColors = [
    "var(--accent)",
    "var(--accent2)",
    "rgba(124,92,255,0.5)",
    "rgba(45,226,230,0.5)",
    "rgba(255,255,255,0.3)",
    "rgba(255,255,255,0.18)"
  ];
  const summaryByExt = (fileSummary?.byExt ?? []) as Array<{ ext: string; fileCount: number; totalBytes: number }>;
  const codeRows = summaryByExt.filter((r) => isCodeExt(r.ext));
  const usageItems = buildPieItems(codeRows, "fileCount", extToLanguageLabel);
  const sizeItems = buildPieItems(codeRows, "totalBytes", extToLanguageLabel);

  return (
    <div>
      <Section title="GitHub OAuth">
        {me?.githubConfigured === false ? (
          <div style={{ color: "var(--muted)" }}>GitHub OAuth is not configured on the API (missing env vars).</div>
        ) : me?.ok ? (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ color: "var(--muted)" }}>
              Connected as <span style={{ fontWeight: 700, color: "var(--textStrong)" }}>{me.user?.login}</span>
            </div>
            <Button
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError(null);
                try {
                  const data = await api.githubRepos();
                  setGhRepos(data.repos ?? []);
                } catch (e) {
                  setError(e);
                } finally {
                  setLoading(false);
                }
              }}
            >
              Load GitHub repos
            </Button>
            <Button
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError(null);
                try {
                  await api.logout();
                  setGhRepos(null);
                  await refresh();
                } catch (e) {
                  setError(e);
                } finally {
                  setLoading(false);
                }
              }}
            >
              Logout
            </Button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ color: "var(--muted)" }}>Not connected.</div>
            <a href={api.githubLoginUrl()} style={{ textDecoration: "none" }}>
              <Button disabled={loading}>Connect GitHub</Button>
            </a>
          </div>
        )}

        {ghRepos ? (
          <div style={{ marginTop: 10 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
              <input
                value={ghQuery}
                onChange={(e) => setGhQuery(e.target.value)}
                placeholder="Filter repos (e.g. owner/name)"
                style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid #ddd", minWidth: 320 }}
              />
              <Button
                disabled={loading}
                onClick={async () => {
                  const visible = ghRepos
                    .filter((r: any) => String(r.full_name ?? "").toLowerCase().includes(ghQuery.trim().toLowerCase()))
                    .slice(0, 25);
                  const next: Record<string, boolean> = { ...ghSelected };
                  for (const r of visible) next[String(r.full_name)] = true;
                  setGhSelected(next);
                }}
              >
                Select visible
              </Button>
              <Button
                disabled={loading}
                onClick={() => {
                  setGhSelected({});
                }}
              >
                Clear selection
              </Button>
              <Button
                disabled={loading || !Object.values(ghSelected).some(Boolean)}
                onClick={async () => {
                  setLoading(true);
                  setError(null);
                  setLastClone(null);
                  try {
                    const selectedRepos = ghRepos.filter((r: any) => ghSelected[String(r.full_name)]);
                    for (const r of selectedRepos) {
                      await api.githubClone(String(r.full_name), String(r.clone_url));
                    }
                    await refresh();
                  } catch (e) {
                    setError(e);
                  } finally {
                    setLoading(false);
                  }
                }}
              >
                Clone & add selected
              </Button>
            </div>
            <Table
              columns={["", "Repo", "Private", "Default branch", "Pushed", "Action"]}
              rows={ghRepos
                .filter((r: any) => String(r.full_name ?? "").toLowerCase().includes(ghQuery.trim().toLowerCase()))
                .slice(0, 25)
                .map((r: any) => [
                  <input
                    key={`sel-${r.full_name}`}
                    type="checkbox"
                    checked={!!ghSelected[String(r.full_name)]}
                    onChange={(e) => setGhSelected((p) => ({ ...p, [String(r.full_name)]: e.target.checked }))}
                  />,
                <a key={r.full_name} href={r.html_url} target="_blank" rel="noreferrer">
                  {r.full_name}
                </a>,
                r.private ? "yes" : "no",
                r.default_branch ?? "",
                r.pushed_at ? String(r.pushed_at).slice(0, 10) : "—",
                <Button
                  key={`clone-${r.full_name}`}
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    setError(null);
                    setLastClone(null);
                    try {
                      const res = await api.githubClone(String(r.full_name), String(r.clone_url));
                      setLastClone({ repoId: res.repo.id, path: res.clonedPath });
                    } catch (e) {
                      setError(e);
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  Clone & add
                </Button>
                ])}
            />
            <div style={{ marginTop: 6, color: "var(--muted)" }}>
              Showing first 25 matching filter.
            </div>
            {lastClone ? (
              <div style={{ marginTop: 8, color: "var(--muted)" }}>
                Added repo <span style={{ fontWeight: 700 }}>#{lastClone.repoId}</span> at <code>{lastClone.path}</code>. Switch to the Project view to analyze it.
              </div>
            ) : null}
          </div>
        ) : null}
      </Section>

      <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ fontWeight: 700 }}>Repo</div>
        <Select value={selectedRepoId ?? ""} onChange={(e) => setSelectedRepoId(Number(e.target.value))}>
          {repos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.id})
            </option>
          ))}
          {!repos.length ? <option value="">No repos yet</option> : null}
        </Select>
        <Button disabled={loading || selectedRepoId == null} onClick={runBehavior}>
          Run behavior analysis
        </Button>
        <Button disabled={loading || selectedRepoId == null} onClick={loadBehavior}>
          Load cached behavior
        </Button>
      </div>

      {error ? (
        <div style={{ marginTop: 12 }}>
          <ErrorBox error={error} />
        </div>
      ) : null}

      {dev ? (
        <>
          <Section title="Developer Patterns View">
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 700 }}>{dev.stats?.commitsTotal ?? 0}</div>
                <div style={{ color: "var(--muted)" }}>Commits</div>
              </div>
              <div>
                <div style={{ fontWeight: 700 }}>{dev.stats?.filesTouchedTotal ?? 0}</div>
                <div style={{ color: "var(--muted)" }}>Files touched</div>
              </div>
              <div>
                <div style={{ color: "var(--muted)", marginBottom: 4 }}>Last 30 days activity</div>
                {hasActivity ? <Sparkline points={last30Points} /> : <div style={{ color: "var(--muted)" }}>No commit activity data.</div>}
              </div>
            </div>
          </Section>

          <Section title="Repository composition">
            {summaryError ? (
              <div style={{ color: "var(--muted)" }}>Could not load file summary.</div>
            ) : summaryLoading ? (
              <div style={{ color: "var(--muted)" }}>Loading file summary...</div>
            ) : summaryByExt.length ? (
              <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
                <div className="stat" style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Code languages (by files)</div>
                  <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                    <PieChart items={usageItems} colors={pieColors} size={180} />
                    <div style={{ display: "grid", gap: 6 }}>
                      {usageItems.map((item, idx) => (
                        <div key={`usage-${item.label}`} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12 }}>
                          <span style={{ width: 10, height: 10, borderRadius: 6, background: pieColors[idx % pieColors.length] }} />
                          <span>{item.label}</span>
                          <span style={{ color: "var(--muted)" }}>{item.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="stat" style={{ textAlign: "left" }}>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Code languages (by bytes)</div>
                  <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                    <PieChart items={sizeItems} colors={pieColors} size={180} />
                    <div style={{ display: "grid", gap: 6 }}>
                      {sizeItems.map((item, idx) => (
                        <div key={`size-${item.label}`} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12 }}>
                          <span style={{ width: 10, height: 10, borderRadius: 6, background: pieColors[idx % pieColors.length] }} />
                          <span>{item.label}</span>
                          <span style={{ color: "var(--muted)" }}>{formatBytes(item.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ color: "var(--muted)" }}>No file summary data yet. Run a scan first.</div>
            )}
          </Section>

          <Section title="Churn by module">
            {hasChurnByModule ? (
              <BarChart width={820} height={240} items={churnByModule.map((x) => ({ label: x.module, value: x.churn }))} />
            ) : (
              <div style={{ color: "var(--muted)" }}>No churn data available yet.</div>
            )}
          </Section>

          <Section title="Most edited files (by churn)">
            <Table
              columns={["File", "Churn", "Commits"]}
              rows={(dev.topFilesByChurn ?? []).slice(0, 20).map((r: any) => [<code key={r.path}>{r.path}</code>, String(r.churn), String(r.commits)])}
            />
          </Section>

          <Section title="Churn by module (table)">
            <Table columns={["Module", "Churn", "Commits"]} rows={(dev.churnByModule ?? []).map((r: any) => [r.module, String(r.churn), String(r.commits)])} />
          </Section>

          <Section title="Refactor windows">
            <Table
              columns={["Window", "Commits", "Files", "Renames", "Reason"]}
              rows={(dev.refactorWindows ?? []).slice(0, 20).map((w: any, idx: number) => [
                <span key={idx}>
                  <code>{w.startDay}</code> → <code>{w.endDay}</code>
                </span>,
                String(w.commitCount),
                String(w.filesTouched),
                String(w.renames),
                w.reason
              ])}
            />
          </Section>
        </>
      ) : null}
    </div>
  );
}

function buildPieItems(
  rows: Array<{ ext: string; fileCount: number; totalBytes: number }>,
  key: "fileCount" | "totalBytes",
  labelForExt?: (ext: string) => string
) {
  const sorted = [...rows].sort((a, b) => b[key] - a[key]);
  const top = sorted.slice(0, 5).map((row) => ({
    label: labelForExt ? labelForExt(row.ext) : row.ext || "(none)",
    value: row[key]
  }));
  const otherValue = sorted.slice(5).reduce((sum, row) => sum + row[key], 0);
  if (otherValue > 0) top.push({ label: "Other", value: otherValue });
  return top;
}

function isCodeExt(ext: string): boolean {
  const e = String(ext || "").toLowerCase();
  return [
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".mts",
    ".cts",
    ".html",
    ".css",
    ".scss",
    ".less",
    ".json",
    ".md",
    ".yml",
    ".yaml",
    ".go",
    ".py",
    ".rb",
    ".php",
    ".java",
    ".kt",
    ".rs",
    ".c",
    ".cpp",
    ".h",
    ".hpp",
    ".sh",
    ".bash",
    ".zsh",
    ".swift"
  ].includes(e);
}

function extToLanguageLabel(ext: string): string {
  const e = String(ext || "").toLowerCase();
  const map: Record<string, string> = {
    ".ts": "TypeScript",
    ".tsx": "TSX",
    ".js": "JavaScript",
    ".jsx": "JSX",
    ".mjs": "JavaScript (ESM)",
    ".cjs": "JavaScript (CJS)",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".less": "Less",
    ".json": "JSON",
    ".md": "Markdown",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".go": "Go",
    ".py": "Python",
    ".rb": "Ruby",
    ".php": "PHP",
    ".java": "Java",
    ".kt": "Kotlin",
    ".rs": "Rust",
    ".c": "C",
    ".cpp": "C++",
    ".h": "C/C++ Header",
    ".hpp": "C++ Header",
    ".sh": "Shell",
    ".bash": "Shell",
    ".zsh": "Shell",
    ".swift": "Swift"
  };
  return map[e] ?? (e || "(none)");
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes)) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = Math.max(0, bytes);
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}
