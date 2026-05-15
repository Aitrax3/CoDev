import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React from "react";
import { api } from "../api.js";
import { Button, ErrorBox, Section } from "../components.js";
import { BarChart, Heatmap } from "../charts.js";
export default function IntelligenceView() {
    const [repos, setRepos] = React.useState([]);
    const [selected, setSelected] = React.useState({});
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState(null);
    const [result, setResult] = React.useState(null);
    async function refresh() {
        const list = await api.listRepos();
        setRepos(list);
        if (!Object.keys(selected).length) {
            const initial = {};
            for (const r of list.slice(0, 3))
                initial[r.id] = true;
            setSelected(initial);
        }
    }
    React.useEffect(() => {
        refresh().catch(setError);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    function selectedIds() {
        return repos.filter((r) => selected[r.id]).map((r) => r.id);
    }
    async function compare() {
        const ids = selectedIds();
        if (ids.length < 2)
            return;
        setLoading(true);
        setError(null);
        try {
            const data = await api.compare(ids);
            setResult(data);
        }
        catch (e) {
            setError(e);
        }
        finally {
            setLoading(false);
        }
    }
    const labels = repos.filter((r) => selected[r.id]).map((r) => `${r.id}:${r.name}`.slice(0, 24));
    const comparisons = (result?.comparisons ?? []);
    const nameById = React.useMemo(() => {
        const m = new Map();
        repos.forEach((r) => m.set(r.id, r.name));
        return m;
    }, [repos]);
    const matrix = React.useMemo(() => {
        if (!result || !labels.length)
            return [];
        const ids = repos.filter((r) => selected[r.id]).map((r) => r.id);
        const idx = new Map();
        ids.forEach((id, i) => idx.set(id, i));
        const m = Array.from({ length: ids.length }, () => Array.from({ length: ids.length }, () => 1));
        for (const c of result.comparisons ?? []) {
            const i = idx.get(c.aRepoId);
            const j = idx.get(c.bRepoId);
            if (i == null || j == null)
                continue;
            m[i][j] = c.similarity ?? 0;
            m[j][i] = c.similarity ?? 0;
        }
        return m;
    }, [labels.length, repos, result, selected]);
    const avgSimilarity = comparisons.length
        ? comparisons.reduce((sum, c) => sum + (c.similarity ?? 0), 0) / comparisons.length
        : 0;
    const bestComparison = comparisons.reduce((best, c) => {
        if (!best)
            return c;
        return (c.similarity ?? 0) > (best.similarity ?? 0) ? c : best;
    }, null);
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
    function formatScore(score) {
        return (score ?? 0).toFixed(3);
    }
    function scoreBand(score) {
        const val = score ?? 0;
        if (val >= 0.75)
            return "High";
        if (val >= 0.45)
            return "Medium";
        return "Low";
    }
    return (_jsxs("div", { children: [_jsxs(Section, { title: "Select repositories", children: [_jsx("div", { style: { display: "grid", gap: 6 }, children: repos.map((r) => (_jsxs("label", { style: { display: "flex", gap: 8, alignItems: "center" }, children: [_jsx("input", { type: "checkbox", checked: !!selected[r.id], onChange: (e) => setSelected((prev) => ({ ...prev, [r.id]: e.target.checked })) }), _jsx("span", { style: { fontWeight: 600 }, children: r.name }), _jsxs("span", { style: { color: "var(--muted)" }, children: ["(", r.id, ")"] }), _jsx("code", { style: { color: "var(--muted)" }, children: r.path })] }, r.id))) }), _jsx("div", { style: { marginTop: 10 }, children: _jsx(Button, { disabled: loading || selectedIds().length < 2, onClick: compare, children: "Compare selected repos" }) })] }), error ? (_jsx("div", { style: { marginTop: 12 }, children: _jsx(ErrorBox, { error: error }) })) : null, result ? (_jsxs(_Fragment, { children: [_jsx(Section, { title: "Similarity overview", children: _jsxs("div", { style: { display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }, children: [_jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: comparisons.length }), _jsx("div", { className: "statLbl", children: "Comparisons" })] }), _jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: formatScore(avgSimilarity) }), _jsx("div", { className: "statLbl", children: "Average similarity" })] }), _jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: bestComparison ? formatScore(bestComparison.similarity) : "—" }), _jsxs("div", { className: "statLbl", children: ["Top match ", bestComparison ? `(${bestComparison.aRepoId} ↔ ${bestComparison.bRepoId})` : ""] })] })] }) }), _jsx(Section, { title: "Similarity checks (by category)", children: comparisons.length ? (_jsx("div", { style: { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }, children: topComparisons.map((c, idx) => {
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
                                return (_jsxs("div", { className: "stat", style: { textAlign: "left" }, children: [_jsxs("div", { style: { fontWeight: 700, marginBottom: 6 }, children: ["Repo ", c.aRepoId, " \u2194 ", c.bRepoId] }), _jsxs("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }, children: [_jsx("span", { style: { color: "var(--muted)" }, children: "Overall similarity" }), _jsx("span", { style: { fontWeight: 700 }, children: formatScore(c.similarity) })] }), checks.map((check) => (_jsxs("div", { style: { marginTop: 6 }, children: [_jsxs("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 12 }, children: [_jsx("span", { children: check.label }), _jsxs("span", { children: [scoreBand(check.value), " \u00B7 ", formatScore(check.value)] })] }), _jsx("div", { style: { color: "var(--muted)", fontSize: 11 }, children: check.description })] }, check.label)))] }, `${c.aRepoId}-${c.bRepoId}-${idx}`));
                            }) })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "No comparison data yet." })) }), _jsx(Section, { title: "Graph: similarity ranking", children: pairItems.length ? (_jsx(BarChart, { width: 980, height: 260, items: pairItems, maxLabelLen: 26 })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "Select 2+ repos and compare." })) }), _jsx(Section, { title: "Graph: similarity heatmap", children: matrix.length ? _jsx(Heatmap, { labels: labels, matrix: matrix }) : _jsx("div", { style: { color: "var(--muted)" }, children: "Select 2+ repos and compare." }) }), _jsx(Section, { title: "Shared patterns", children: _jsxs("div", { style: { display: "flex", gap: 16, flexWrap: "wrap" }, children: [_jsxs("div", { style: { flex: 1, minWidth: 360 }, children: [_jsx("div", { style: { fontWeight: 700, marginBottom: 6 }, children: "Hot basenames" }), _jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: (result.sharedPatterns?.hotBasenames ?? []).map((b) => (_jsx("code", { style: { padding: "2px 6px", background: "var(--panel2)", border: "1px solid var(--border)", borderRadius: 6 }, children: b }, b))) })] }), _jsxs("div", { style: { flex: 1, minWidth: 360 }, children: [_jsx("div", { style: { fontWeight: 700, marginBottom: 6 }, children: "Path tokens" }), _jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 }, children: (result.sharedPatterns?.pathTokens ?? []).map((t) => (_jsx("code", { style: { padding: "2px 6px", background: "var(--panel2)", border: "1px solid var(--border)", borderRadius: 6 }, children: t }, t))) })] })] }) })] })) : null] }));
}
