import React from "react";
import { api, type Repo } from "../api.js";
import { Button, ErrorBox, Section } from "../components.js";
import { BarChart, Heatmap } from "../charts.js";

export default function IntelligenceView() {
  const [repos, setRepos] = React.useState<Repo[]>([]);
  const [selected, setSelected] = React.useState<Record<number, boolean>>({});
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [result, setResult] = React.useState<any>(null);

  async function refresh() {
    const list = await api.listRepos();
    setRepos(list);
    if (!Object.keys(selected).length) {
      const initial: Record<number, boolean> = {};
      for (const r of list.slice(0, 3)) initial[r.id] = true;
      setSelected(initial);
    }
  }

  React.useEffect(() => {
    refresh().catch(setError);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectedIds(): number[] {
    return repos.filter((r) => selected[r.id]).map((r) => r.id);
  }

  async function compare() {
    const ids = selectedIds();
    if (ids.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.compare(ids);
      setResult(data);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }

  const labels = repos.filter((r) => selected[r.id]).map((r) => `${r.id}:${r.name}`.slice(0, 24));
  const comparisons = (result?.comparisons ?? []) as Array<any>;
  const nameById = React.useMemo(() => {
    const m = new Map<number, string>();
    repos.forEach((r) => m.set(r.id, r.name));
    return m;
  }, [repos]);
  const matrix = React.useMemo(() => {
    if (!result || !labels.length) return [];
    const ids = repos.filter((r) => selected[r.id]).map((r) => r.id);
    const idx = new Map<number, number>();
    ids.forEach((id, i) => idx.set(id, i));
    const m = Array.from({ length: ids.length }, () => Array.from({ length: ids.length }, () => 1));
    for (const c of result.comparisons ?? []) {
      const i = idx.get(c.aRepoId);
      const j = idx.get(c.bRepoId);
      if (i == null || j == null) continue;
      m[i]![j] = c.similarity ?? 0;
      m[j]![i] = c.similarity ?? 0;
    }
    return m;
  }, [labels.length, repos, result, selected]);
  const avgSimilarity = comparisons.length
    ? comparisons.reduce((sum, c) => sum + (c.similarity ?? 0), 0) / comparisons.length
    : 0;
  const bestComparison = comparisons.reduce((best, c) => {
    if (!best) return c;
    return (c.similarity ?? 0) > (best.similarity ?? 0) ? c : best;
  }, null as any);
  const topComparisons = comparisons.slice(0, 6);
  const pairItems = React.useMemo(() => {
    return [...comparisons]
      .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))
      .slice(0, 12)
      .map((c) => {
        const aName = nameById.get(c.aRepoId) ?? "Repo";
        const bName = nameById.get(c.bRepoId) ?? "Repo";
        return {
          label: `${c.aRepoId}:${aName} ↔ ${c.bRepoId}:${bName}`,
          value: Number(c.similarity ?? 0)
        };
      });
  }, [comparisons, nameById]);

  function formatScore(score: number | null | undefined) {
    return (score ?? 0).toFixed(3);
  }

  function scoreBand(score: number | null | undefined) {
    const val = score ?? 0;
    if (val >= 0.75) return "High";
    if (val >= 0.45) return "Medium";
    return "Low";
  }

  return (
    <div>
      <Section title="Select repositories">
        <div style={{ display: "grid", gap: 6 }}>
          {repos.map((r) => (
            <label key={r.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={!!selected[r.id]}
                onChange={(e) => setSelected((prev) => ({ ...prev, [r.id]: e.target.checked }))}
              />
              <span style={{ fontWeight: 600 }}>{r.name}</span>
              <span style={{ color: "var(--muted)" }}>({r.id})</span>
              <code style={{ color: "var(--muted)" }}>{r.path}</code>
            </label>
          ))}
        </div>

        <div style={{ marginTop: 10 }}>
          <Button disabled={loading || selectedIds().length < 2} onClick={compare}>
            Compare selected repos
          </Button>
        </div>
      </Section>

      {error ? (
        <div style={{ marginTop: 12 }}>
          <ErrorBox error={error} />
        </div>
      ) : null}

      {result ? (
        <>
          <Section title="Similarity overview">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
              <div className="stat">
                <div className="statNum">{comparisons.length}</div>
                <div className="statLbl">Comparisons</div>
              </div>
              <div className="stat">
                <div className="statNum">{formatScore(avgSimilarity)}</div>
                <div className="statLbl">Average similarity</div>
              </div>
              <div className="stat">
                <div className="statNum">
                  {bestComparison ? formatScore(bestComparison.similarity) : "—"}
                </div>
                <div className="statLbl">
                  Top match {bestComparison ? `(${bestComparison.aRepoId} ↔ ${bestComparison.bRepoId})` : ""}
                </div>
              </div>
            </div>
          </Section>

          <Section title="Similarity checks (by category)">
            {comparisons.length ? (
              <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
                {topComparisons.map((c: any, idx: number) => {
                  const checks = [
                    {
                      label: "Structure",
                      value: c.components?.pathTokenJaccard,
                      description: "Shared directory tokens"
                    },
                    {
                      label: "File types",
                      value: c.components?.extDistribution,
                      description: "Similar file extension distribution"
                    },
                    {
                      label: "Naming",
                      value: c.components?.hotBasenameOverlap,
                      description: "Overlap in hot basenames"
                    }
                  ];
                  return (
                    <div key={`${c.aRepoId}-${c.bRepoId}-${idx}`} className="stat" style={{ textAlign: "left" }}>
                      <div style={{ fontWeight: 700, marginBottom: 6 }}>
                        Repo {c.aRepoId} ↔ {c.bRepoId}
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                        <span style={{ color: "var(--muted)" }}>Overall similarity</span>
                        <span style={{ fontWeight: 700 }}>{formatScore(c.similarity)}</span>
                      </div>
                      {checks.map((check) => (
                        <div key={check.label} style={{ marginTop: 6 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                            <span>{check.label}</span>
                            <span>
                              {scoreBand(check.value)} · {formatScore(check.value)}
                            </span>
                          </div>
                          <div style={{ color: "var(--muted)", fontSize: 11 }}>{check.description}</div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ color: "var(--muted)" }}>No comparison data yet.</div>
            )}
          </Section>

          <Section title="Graph: similarity ranking">
            {pairItems.length ? (
              <BarChart width={980} height={260} items={pairItems} maxLabelLen={26} />
            ) : (
              <div style={{ color: "var(--muted)" }}>Select 2+ repos and compare.</div>
            )}
          </Section>

          <Section title="Graph: similarity heatmap">
            {matrix.length ? <Heatmap labels={labels} matrix={matrix} /> : <div style={{ color: "var(--muted)" }}>Select 2+ repos and compare.</div>}
          </Section>

          <Section title="Shared patterns">
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 360 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Hot basenames</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {(result.sharedPatterns?.hotBasenames ?? []).map((b: string) => (
                    <code key={b} style={{ padding: "2px 6px", background: "var(--panel2)", border: "1px solid var(--border)", borderRadius: 6 }}>
                      {b}
                    </code>
                  ))}
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 360 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Path tokens</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {(result.sharedPatterns?.pathTokens ?? []).map((t: string) => (
                    <code key={t} style={{ padding: "2px 6px", background: "var(--panel2)", border: "1px solid var(--border)", borderRadius: 6 }}>
                      {t}
                    </code>
                  ))}
                </div>
              </div>
            </div>
          </Section>
        </>
      ) : null}
    </div>
  );
}
