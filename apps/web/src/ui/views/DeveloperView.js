import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React from "react";
import { api } from "../api.js";
import { Button, ErrorBox, Section, Select, Table } from "../components.js";
import { BarChart, PieChart, Sparkline } from "../charts.js";
export default function DeveloperView() {
    const [repos, setRepos] = React.useState([]);
    const [selectedRepoId, setSelectedRepoId] = React.useState(null);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState(null);
    const [dev, setDev] = React.useState(null);
    const [fileSummary, setFileSummary] = React.useState(null);
    const [summaryLoading, setSummaryLoading] = React.useState(false);
    const [summaryError, setSummaryError] = React.useState(null);
    const [me, setMe] = React.useState(null);
    const [ghRepos, setGhRepos] = React.useState(null);
    const [lastClone, setLastClone] = React.useState(null);
    const [ghQuery, setGhQuery] = React.useState("");
    const [ghSelected, setGhSelected] = React.useState({});
    async function refresh() {
        setError(null);
        const list = await api.listRepos();
        setRepos(list);
        if (selectedRepoId == null && list.length)
            setSelectedRepoId(list[0].id);
        try {
            const who = await api.me();
            setMe(who);
        }
        catch {
            setMe(null);
        }
    }
    React.useEffect(() => {
        refresh().catch(setError);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    async function runBehavior() {
        if (selectedRepoId == null)
            return;
        setLoading(true);
        setError(null);
        try {
            await api.analyzeRepo(selectedRepoId, ["behavior"]);
            const data = await api.getDeveloper(selectedRepoId);
            setDev(data);
            await loadFileSummary(selectedRepoId);
        }
        catch (e) {
            setError(e);
        }
        finally {
            setLoading(false);
        }
    }
    async function loadBehavior() {
        if (selectedRepoId == null)
            return;
        setLoading(true);
        setError(null);
        try {
            const data = await api.getDeveloper(selectedRepoId);
            setDev(data);
            await loadFileSummary(selectedRepoId);
        }
        catch (e) {
            setError(e);
        }
        finally {
            setLoading(false);
        }
    }
    async function loadFileSummary(repoId) {
        setSummaryLoading(true);
        setSummaryError(null);
        try {
            const summary = await api.getRepoFileSummary(repoId);
            setFileSummary(summary);
        }
        catch (e) {
            setSummaryError(e);
            setFileSummary(null);
        }
        finally {
            setSummaryLoading(false);
        }
    }
    React.useEffect(() => {
        if (selectedRepoId == null)
            return;
        loadFileSummary(selectedRepoId).catch(setSummaryError);
    }, [selectedRepoId]);
    const activity = (dev?.commitActivityByDay ?? []);
    const last30 = activity.slice(-30);
    const last30Points = last30.map((x) => x.commits);
    const hasActivity = last30Points.length > 0;
    const churnByModule = (dev?.churnByModule ?? []);
    const hasChurnByModule = churnByModule.length > 0;
    const pieColors = [
        "var(--accent)",
        "var(--accent2)",
        "rgba(124,92,255,0.5)",
        "rgba(45,226,230,0.5)",
        "rgba(255,255,255,0.3)",
        "rgba(255,255,255,0.18)"
    ];
    const summaryByExt = (fileSummary?.byExt ?? []);
    const codeRows = summaryByExt.filter((r) => isCodeExt(r.ext));
    const usageItems = buildPieItems(codeRows, "fileCount", extToLanguageLabel);
    const sizeItems = buildPieItems(codeRows, "totalBytes", extToLanguageLabel);
    return (_jsxs("div", { children: [_jsxs(Section, { title: "GitHub OAuth", children: [me?.githubConfigured === false ? (_jsx("div", { style: { color: "var(--muted)" }, children: "GitHub OAuth is not configured on the API (missing env vars)." })) : me?.ok ? (_jsxs("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }, children: [_jsxs("div", { style: { color: "var(--muted)" }, children: ["Connected as ", _jsx("span", { style: { fontWeight: 700, color: "var(--textStrong)" }, children: me.user?.login })] }), _jsx(Button, { disabled: loading, onClick: async () => {
                                    setLoading(true);
                                    setError(null);
                                    try {
                                        const data = await api.githubRepos();
                                        setGhRepos(data.repos ?? []);
                                    }
                                    catch (e) {
                                        setError(e);
                                    }
                                    finally {
                                        setLoading(false);
                                    }
                                }, children: "Load GitHub repos" }), _jsx(Button, { disabled: loading, onClick: async () => {
                                    setLoading(true);
                                    setError(null);
                                    try {
                                        await api.logout();
                                        setGhRepos(null);
                                        await refresh();
                                    }
                                    catch (e) {
                                        setError(e);
                                    }
                                    finally {
                                        setLoading(false);
                                    }
                                }, children: "Logout" })] })) : (_jsxs("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }, children: [_jsx("div", { style: { color: "var(--muted)" }, children: "Not connected." }), _jsx("a", { href: api.githubLoginUrl(), style: { textDecoration: "none" }, children: _jsx(Button, { disabled: loading, children: "Connect GitHub" }) })] })), ghRepos ? (_jsxs("div", { style: { marginTop: 10 }, children: [_jsxs("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }, children: [_jsx("input", { value: ghQuery, onChange: (e) => setGhQuery(e.target.value), placeholder: "Filter repos (e.g. owner/name)", style: { padding: "6px 8px", borderRadius: 6, border: "1px solid #ddd", minWidth: 320 } }), _jsx(Button, { disabled: loading, onClick: async () => {
                                            const visible = ghRepos
                                                .filter((r) => String(r.full_name ?? "").toLowerCase().includes(ghQuery.trim().toLowerCase()))
                                                .slice(0, 25);
                                            const next = { ...ghSelected };
                                            for (const r of visible)
                                                next[String(r.full_name)] = true;
                                            setGhSelected(next);
                                        }, children: "Select visible" }), _jsx(Button, { disabled: loading, onClick: () => {
                                            setGhSelected({});
                                        }, children: "Clear selection" }), _jsx(Button, { disabled: loading || !Object.values(ghSelected).some(Boolean), onClick: async () => {
                                            setLoading(true);
                                            setError(null);
                                            setLastClone(null);
                                            try {
                                                const selectedRepos = ghRepos.filter((r) => ghSelected[String(r.full_name)]);
                                                for (const r of selectedRepos) {
                                                    await api.githubClone(String(r.full_name), String(r.clone_url));
                                                }
                                                await refresh();
                                            }
                                            catch (e) {
                                                setError(e);
                                            }
                                            finally {
                                                setLoading(false);
                                            }
                                        }, children: "Clone & add selected" })] }), _jsx(Table, { columns: ["", "Repo", "Private", "Default branch", "Pushed", "Action"], rows: ghRepos
                                    .filter((r) => String(r.full_name ?? "").toLowerCase().includes(ghQuery.trim().toLowerCase()))
                                    .slice(0, 25)
                                    .map((r) => [
                                    _jsx("input", { type: "checkbox", checked: !!ghSelected[String(r.full_name)], onChange: (e) => setGhSelected((p) => ({ ...p, [String(r.full_name)]: e.target.checked })) }, `sel-${r.full_name}`),
                                    _jsx("a", { href: r.html_url, target: "_blank", rel: "noreferrer", children: r.full_name }, r.full_name),
                                    r.private ? "yes" : "no",
                                    r.default_branch ?? "",
                                    r.pushed_at ? String(r.pushed_at).slice(0, 10) : "—",
                                    _jsx(Button, { disabled: loading, onClick: async () => {
                                            setLoading(true);
                                            setError(null);
                                            setLastClone(null);
                                            try {
                                                const res = await api.githubClone(String(r.full_name), String(r.clone_url));
                                                setLastClone({ repoId: res.repo.id, path: res.clonedPath });
                                            }
                                            catch (e) {
                                                setError(e);
                                            }
                                            finally {
                                                setLoading(false);
                                            }
                                        }, children: "Clone & add" }, `clone-${r.full_name}`)
                                ]) }), _jsx("div", { style: { marginTop: 6, color: "var(--muted)" }, children: "Showing first 25 matching filter." }), lastClone ? (_jsxs("div", { style: { marginTop: 8, color: "var(--muted)" }, children: ["Added repo ", _jsxs("span", { style: { fontWeight: 700 }, children: ["#", lastClone.repoId] }), " at ", _jsx("code", { children: lastClone.path }), ". Switch to the Project view to analyze it."] })) : null] })) : null] }), _jsxs("div", { style: { display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }, children: [_jsx("div", { style: { fontWeight: 700 }, children: "Repo" }), _jsxs(Select, { value: selectedRepoId ?? "", onChange: (e) => setSelectedRepoId(Number(e.target.value)), children: [repos.map((r) => (_jsxs("option", { value: r.id, children: [r.name, " (", r.id, ")"] }, r.id))), !repos.length ? _jsx("option", { value: "", children: "No repos yet" }) : null] }), _jsx(Button, { disabled: loading || selectedRepoId == null, onClick: runBehavior, children: "Run behavior analysis" }), _jsx(Button, { disabled: loading || selectedRepoId == null, onClick: loadBehavior, children: "Load cached behavior" })] }), error ? (_jsx("div", { style: { marginTop: 12 }, children: _jsx(ErrorBox, { error: error }) })) : null, dev ? (_jsxs(_Fragment, { children: [_jsx(Section, { title: "Developer Patterns View", children: _jsxs("div", { style: { display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }, children: [_jsxs("div", { children: [_jsx("div", { style: { fontWeight: 700 }, children: dev.stats?.commitsTotal ?? 0 }), _jsx("div", { style: { color: "var(--muted)" }, children: "Commits" })] }), _jsxs("div", { children: [_jsx("div", { style: { fontWeight: 700 }, children: dev.stats?.filesTouchedTotal ?? 0 }), _jsx("div", { style: { color: "var(--muted)" }, children: "Files touched" })] }), _jsxs("div", { children: [_jsx("div", { style: { color: "var(--muted)", marginBottom: 4 }, children: "Last 30 days activity" }), hasActivity ? _jsx(Sparkline, { points: last30Points }) : _jsx("div", { style: { color: "var(--muted)" }, children: "No commit activity data." })] })] }) }), _jsx(Section, { title: "Repository composition", children: summaryError ? (_jsx("div", { style: { color: "var(--muted)" }, children: "Could not load file summary." })) : summaryLoading ? (_jsx("div", { style: { color: "var(--muted)" }, children: "Loading file summary..." })) : summaryByExt.length ? (_jsxs("div", { style: { display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }, children: [_jsxs("div", { className: "stat", style: { textAlign: "left" }, children: [_jsx("div", { style: { fontWeight: 700, marginBottom: 8 }, children: "Code languages (by files)" }), _jsxs("div", { style: { display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }, children: [_jsx(PieChart, { items: usageItems, colors: pieColors, size: 180 }), _jsx("div", { style: { display: "grid", gap: 6 }, children: usageItems.map((item, idx) => (_jsxs("div", { style: { display: "flex", gap: 8, alignItems: "center", fontSize: 12 }, children: [_jsx("span", { style: { width: 10, height: 10, borderRadius: 6, background: pieColors[idx % pieColors.length] } }), _jsx("span", { children: item.label }), _jsx("span", { style: { color: "var(--muted)" }, children: item.value })] }, `usage-${item.label}`))) })] })] }), _jsxs("div", { className: "stat", style: { textAlign: "left" }, children: [_jsx("div", { style: { fontWeight: 700, marginBottom: 8 }, children: "Code languages (by bytes)" }), _jsxs("div", { style: { display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }, children: [_jsx(PieChart, { items: sizeItems, colors: pieColors, size: 180 }), _jsx("div", { style: { display: "grid", gap: 6 }, children: sizeItems.map((item, idx) => (_jsxs("div", { style: { display: "flex", gap: 8, alignItems: "center", fontSize: 12 }, children: [_jsx("span", { style: { width: 10, height: 10, borderRadius: 6, background: pieColors[idx % pieColors.length] } }), _jsx("span", { children: item.label }), _jsx("span", { style: { color: "var(--muted)" }, children: formatBytes(item.value) })] }, `size-${item.label}`))) })] })] })] })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "No file summary data yet. Run a scan first." })) }), _jsx(Section, { title: "Churn by module", children: hasChurnByModule ? (_jsx(BarChart, { width: 820, height: 240, items: churnByModule.map((x) => ({ label: x.module, value: x.churn })) })) : (_jsx("div", { style: { color: "var(--muted)" }, children: "No churn data available yet." })) }), _jsx(Section, { title: "Most edited files (by churn)", children: _jsx(Table, { columns: ["File", "Churn", "Commits"], rows: (dev.topFilesByChurn ?? []).slice(0, 20).map((r) => [_jsx("code", { children: r.path }, r.path), String(r.churn), String(r.commits)]) }) }), _jsx(Section, { title: "Churn by module (table)", children: _jsx(Table, { columns: ["Module", "Churn", "Commits"], rows: (dev.churnByModule ?? []).map((r) => [r.module, String(r.churn), String(r.commits)]) }) }), _jsx(Section, { title: "Refactor windows", children: _jsx(Table, { columns: ["Window", "Commits", "Files", "Renames", "Reason"], rows: (dev.refactorWindows ?? []).slice(0, 20).map((w, idx) => [
                                _jsxs("span", { children: [_jsx("code", { children: w.startDay }), " \u2192 ", _jsx("code", { children: w.endDay })] }, idx),
                                String(w.commitCount),
                                String(w.filesTouched),
                                String(w.renames),
                                w.reason
                            ]) }) })] })) : null] }));
}
function buildPieItems(rows, key, labelForExt) {
    const sorted = [...rows].sort((a, b) => b[key] - a[key]);
    const top = sorted.slice(0, 5).map((row) => ({
        label: labelForExt ? labelForExt(row.ext) : row.ext || "(none)",
        value: row[key]
    }));
    const otherValue = sorted.slice(5).reduce((sum, row) => sum + row[key], 0);
    if (otherValue > 0)
        top.push({ label: "Other", value: otherValue });
    return top;
}
function isCodeExt(ext) {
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
function extToLanguageLabel(ext) {
    const e = String(ext || "").toLowerCase();
    const map = {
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
function formatBytes(bytes) {
    if (!Number.isFinite(bytes))
        return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let value = Math.max(0, bytes);
    let idx = 0;
    while (value >= 1024 && idx < units.length - 1) {
        value /= 1024;
        idx += 1;
    }
    return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}
