function apiBase() {
    return import.meta.env?.VITE_API_BASE ?? "http://127.0.0.1:8787";
}
async function requestJson(path, init) {
    const res = await fetch(`${apiBase()}${path}`, {
        credentials: "include",
        ...init,
        headers: { "content-type": "application/json", ...(init?.headers ?? {}) }
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`${res.status} ${res.statusText}: ${text}`);
    }
    return (await res.json());
}
export const api = {
    listRepos() {
        return requestJson("/repos");
    },
    addRepo(input) {
        return requestJson("/repos", { method: "POST", body: JSON.stringify(input) });
    },
    analyzeRepo(repoId, layers) {
        return requestJson(`/repos/${repoId}/analyze`, { method: "POST", body: JSON.stringify({ layers }) });
    },
    getReality(repoId) {
        return requestJson(`/repos/${repoId}/reality`);
    },
    getDeveloper(repoId) {
        return requestJson(`/repos/${repoId}/developer`);
    },
    compare(repoIds) {
        return requestJson(`/intelligence/compare?repoIds=${repoIds.join(",")}`);
    },
    getRepoFileSummary(repoId) {
        return requestJson(`/repos/${repoId}/file-summary`);
    },
    searchProblems(repoId, query) {
        return requestJson(`/problems/search`, { method: "POST", body: JSON.stringify({ repoId, query }) });
    },
    me() {
        return requestJson(`/me`, { method: "GET" });
    },
    githubRepos() {
        return requestJson(`/github/repos`, { method: "GET" });
    },
    githubClone(full_name, clone_url) {
        return requestJson(`/github/clone`, { method: "POST", body: JSON.stringify({ full_name, clone_url }) });
    },
    githubLoginUrl() {
        return `${apiBase()}/auth/github`;
    },
    logout() {
        return requestJson(`/auth/logout`, { method: "POST", body: "{}" });
    }
};
