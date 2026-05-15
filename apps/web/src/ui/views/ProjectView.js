import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React from "react";
import { api } from "../api.js";
import { Button, ErrorBox, Section, Select, Table } from "../components.js";
import { BarChart } from "../charts.js";
export default function ProjectView() {
    const [repos, setRepos] = React.useState([]);
    const [selectedRepoId, setSelectedRepoId] = React.useState(null);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState(null);
    const [reality, setReality] = React.useState(null);
    const [problemQuery, setProblemQuery] = React.useState("");
    const [searchRepoId, setSearchRepoId] = React.useState(null);
    const [problemResult, setProblemResult] = React.useState(null);
    const [problemLoading, setProblemLoading] = React.useState(false);
    const [problemError, setProblemError] = React.useState(null);
    async function refresh() {
        setError(null);
        const list = await api.listRepos();
        setRepos(list);
        if (selectedRepoId == null && list.length)
            setSelectedRepoId(list[0].id);
    }
    React.useEffect(() => {
        refresh().catch(setError);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    async function searchProblems() {
        const query = problemQuery.trim();
        if (!query)
            return;
        setProblemLoading(true);
        setProblemError(null);
        try {
            const data = await api.searchProblems(searchRepoId, query);
            setProblemResult(data);
        }
        catch (e) {
            setProblemError(e);
        }
        finally {
            setProblemLoading(false);
        }
    }
    async function runReality() {
        if (selectedRepoId == null)
            return;
        setLoading(true);
        setError(null);
        try {
            await api.analyzeRepo(selectedRepoId, ["reality"]);
            const r = await api.getReality(selectedRepoId);
            setReality(r);
        }
        catch (e) {
            setError(e);
        }
        finally {
            setLoading(false);
        }
    }
    async function loadReality() {
        if (selectedRepoId == null)
            return;
        setLoading(true);
        setError(null);
        try {
            const r = await api.getReality(selectedRepoId);
            setReality(r);
        }
        catch (e) {
            setError(e);
        }
        finally {
            setLoading(false);
        }
    }
    const selected = repos.find((r) => r.id === selectedRepoId) ?? null;
    const entrypoints = (reality?.stats?.entrypoints ?? []);
    const hasEntrypoints = entrypoints.length > 0;
    const entrypointPreview = entrypoints.slice(0, 6);
    const entrypointOverflow = Math.max(0, entrypoints.length - entrypointPreview.length);
    const coreFiles = (reality?.coreFiles ?? []);
    const unusedFiles = (reality?.unusedFiles ?? []);
    const isolatedModules = (reality?.isolatedModules ?? []);
    return (_jsxs("div", { className: "projectShell", children: [_jsxs("div", { className: "projectTop", children: [_jsxs("div", { children: [_jsx("div", { className: "h1", children: "Project reality check" }), _jsx("div", { className: "muted", children: "Inspect your cloned repositories, run the reality layer, and find relevant code patterns across the entire project." })] }), _jsxs("div", { className: "projectActions", children: [_jsxs("div", { className: "projectSelectGroup", children: [_jsx("div", { style: { fontWeight: 700, minWidth: 70 }, children: "Repo" }), _jsxs(Select, { value: selectedRepoId ?? "", onChange: (e) => setSelectedRepoId(Number(e.target.value)), children: [repos.map((r) => (_jsxs("option", { value: r.id, children: [r.name, " (", r.id, ")"] }, r.id))), !repos.length ? _jsx("option", { value: "", children: "No repos yet" }) : null] })] }), _jsxs("div", { className: "projectButtonGroup", children: [_jsx(Button, { disabled: loading || selectedRepoId == null, onClick: runReality, children: "Run reality analysis" }), _jsx(Button, { disabled: loading || selectedRepoId == null, onClick: loadReality, children: "Load cached reality" })] })] })] }), selected ? (_jsx("div", { className: "projectPanelDetails", children: _jsxs("div", { style: { display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }, children: [_jsxs("div", { children: [_jsx("div", { style: { color: "var(--textStrong)", fontWeight: 600 }, children: "Path" }), _jsx("div", { style: { color: "var(--muted)", fontSize: 13 }, children: selected.path })] }), _jsxs("div", { children: [_jsx("div", { style: { color: "var(--textStrong)", fontWeight: 600 }, children: "Last scanned" }), _jsx("div", { style: { color: "var(--muted)", fontSize: 13 }, children: selected.last_scanned_at ?? "—" })] })] }) })) : null, _jsx(Section, { title: "Repository sources", children: _jsx("div", { style: { color: "var(--muted)", fontSize: 13 }, children: "Repositories are managed via GitHub in the Developer view." }) }), error ? (_jsx("div", { style: { marginTop: 12 }, children: _jsx(ErrorBox, { error: error }) })) : null, _jsxs(Section, { title: "GitHub request search", children: [_jsxs("div", { style: { display: "grid", gap: 14 }, children: [_jsxs("div", { style: { display: "grid", gap: 8, maxWidth: 520 }, children: [_jsxs("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }, children: [_jsx("div", { style: { fontWeight: 700 }, children: "Repo" }), _jsxs(Select, { value: searchRepoId ?? "", onChange: (e) => setSearchRepoId(e.target.value ? Number(e.target.value) : null), children: [_jsx("option", { value: "", children: "All cloned repos" }), repos.map((r) => (_jsxs("option", { value: r.id, children: [r.name, " (", r.id, ")"] }, r.id)))] })] }), _jsx("div", { style: { color: "var(--muted)", fontSize: 13 }, children: "Search GitHub pull requests for the selected cloned repo and show the top 3 relevant request titles and summaries." })] }), _jsx("textarea", { value: problemQuery, onChange: (e) => setProblemQuery(e.target.value), placeholder: 'Beschreibe das Problem, z.B. "css glossy glass-style buttons"', style: {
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
                                } }), _jsx("div", { style: { display: "flex", justifyContent: "flex-end" }, children: _jsx(Button, { disabled: problemLoading || !problemQuery.trim(), onClick: searchProblems, children: "Search GitHub requests" }) })] }), problemError ? (_jsx("div", { style: { marginTop: 10 }, children: _jsx(ErrorBox, { error: problemError }) })) : null, problemResult ? (_jsxs("div", { style: { marginTop: 12 }, children: [_jsxs("div", { style: { color: "var(--muted)", fontSize: 12, marginBottom: 12 }, children: ["Matches found: ", problemResult.totalMatches] }), problemResult.results?.length ? (_jsx("div", { className: "problemResults", children: problemResult.results.map((repo) => (_jsxs("div", { className: "problemRepo", children: [_jsxs("div", { className: "problemRepoHeader", children: [_jsxs("div", { children: [_jsx("div", { style: { fontWeight: 700, fontSize: 16 }, children: repo.repoName }), _jsxs("div", { style: { color: "var(--muted)", fontSize: 12 }, children: ["Repo ID: ", repo.repoId] })] }), _jsxs("div", { style: { color: "var(--muted)", fontSize: 12 }, children: ["Top ", Math.min(repo.matches.length, 5), " results"] })] }), _jsx("div", { className: "problemRepoMatches", children: repo.matches.slice(0, 5).map((match, idx) => (_jsxs("div", { className: "problemMatch", children: [_jsxs("div", { className: "problemMatchMeta", children: [_jsx("span", { style: { fontWeight: 700 }, children: match.title }), _jsxs("span", { style: { color: "var(--muted)", fontSize: 12 }, children: ["PR #", match.number, " \u00B7 ", match.state] })] }), _jsx("div", { className: "problemMatchContext", children: match.bodySnippet || match.summary }), _jsx("pre", { className: "problemCodeBlock", children: _jsx("code", { children: match.summary }) }), _jsxs("div", { className: "problemActionRow", children: [_jsx("a", { href: match.url, target: "_blank", rel: "noreferrer", className: "btn btnPrimary", style: { textDecoration: "none" }, children: "Open PR" }), _jsx("button", { type: "button", className: "btn", onClick: () => {
                                                                    navigator.clipboard.writeText(match.url);
                                                                }, children: "Copy link" })] })] }, `${repo.repoId}-${idx}`))) })] }, repo.repoId))) })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "No matches found for this query." }))] })) : null] }), reality ? (_jsxs(_Fragment, { children: [_jsxs(Section, { title: "Reality summary", children: [_jsxs("div", { style: { display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }, children: [_jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: reality.stats?.jsTsFileCount ?? 0 }), _jsx("div", { className: "statLbl", children: "JS/TS files" })] }), _jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: reality.stats?.edgeCount ?? 0 }), _jsx("div", { className: "statLbl", children: "Dependency edges" })] }), _jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: entrypoints.length }), _jsx("div", { className: "statLbl", children: "Entrypoints inferred" })] }), _jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: unusedFiles.length }), _jsx("div", { className: "statLbl", children: "Unused files" })] }), _jsxs("div", { className: "stat", children: [_jsx("div", { className: "statNum", children: isolatedModules.length }), _jsx("div", { className: "statLbl", children: "Isolated modules" })] })] }), hasEntrypoints ? (_jsxs("div", { style: { marginTop: 8, color: "var(--muted)", fontSize: 12 }, children: ["Entrypoints inferred: ", entrypointPreview.map((p) => (_jsx("code", { style: { marginRight: 6 }, children: p }, p))), entrypointOverflow ? _jsxs("span", { children: ["+", entrypointOverflow, " more"] }) : null] })) : (_jsx("div", { style: { marginTop: 8, color: "var(--muted)", fontSize: 12 }, children: "No entrypoints inferred, so unused-file detection was skipped." }))] }), _jsxs(Section, { title: "Core dependency hubs", children: [_jsx("div", { style: { color: "var(--muted)", fontSize: 12, marginBottom: 8 }, children: "Files imported by many others (high in-degree). These are the most central dependencies." }), coreFiles.length ? (_jsx(BarChart, { width: 820, height: 240, items: coreFiles.map((r) => ({ label: String(r.path), value: Number(r.indegree ?? 0) })) })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "No dependency hub data available yet." })), _jsx("div", { style: { marginTop: 8 }, children: _jsx(Table, { columns: ["File", "In-degree"], rows: coreFiles.map((r) => [_jsx("code", { children: r.path }, r.path), String(r.indegree)]) }) })] }), _jsxs(Section, { title: "Unused files (from entrypoints)", children: [_jsx("div", { style: { color: "var(--muted)", fontSize: 12, marginBottom: 8 }, children: "Files not reachable from inferred entrypoints." }), hasEntrypoints ? (_jsx(Table, { columns: ["File"], rows: unusedFiles.map((p) => [_jsx("code", { children: p }, p)]) })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "No entrypoints detected, so there is no unused-file list." }))] }), _jsxs(Section, { title: "Isolated modules", children: [_jsx("div", { style: { color: "var(--muted)", fontSize: 12, marginBottom: 8 }, children: "Files with zero in-degree and zero out-degree." }), _jsx(Table, { columns: ["File"], rows: isolatedModules.map((p) => [_jsx("code", { children: p }, p)]) })] })] })) : null] }));
}
