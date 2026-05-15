export type GitHubUser = {
  login: string;
  id: number;
  html_url: string;
};

export type GitHubRepo = {
  id: number;
  full_name: string;
  private: boolean;
  html_url: string;
  clone_url: string;
  ssh_url: string;
  default_branch: string;
  pushed_at: string | null;
};

async function ghRequest<T>(accessToken: string, url: string, extraHeaders: Record<string, string> = {}): Promise<T> {
  const res = await fetch(url, {
    headers: {
      accept: extraHeaders.accept ?? "application/vnd.github+json",
      authorization: `Bearer ${accessToken}`,
      "user-agent": "developer-intelligence-layer",
      ...extraHeaders
    }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API ${res.status}: ${text}`);
  }
  return (await res.json()) as T;
}

export function getViewer(accessToken: string): Promise<GitHubUser> {
  return ghRequest(accessToken, "https://api.github.com/user");
}

export async function listRepos(accessToken: string): Promise<GitHubRepo[]> {
  const perPage = 100;
  const out: GitHubRepo[] = [];
  for (let page = 1; page <= 5; page++) {
    const url = new URL("https://api.github.com/user/repos");
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));
    url.searchParams.set("sort", "pushed");
    const batch = await ghRequest<GitHubRepo[]>(accessToken, url.toString());
    out.push(...batch);
    if (batch.length < perPage) break;
  }
  return out;
}

export type GitHubPullRequest = {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: string;
  user: { login: string };
  created_at: string;
  updated_at: string;
};

export async function searchPullRequests(accessToken: string, repoFullName: string, query: string): Promise<GitHubPullRequest[]> {
  const searchQuery = `${query} repo:${repoFullName} is:pr`;
  const url = new URL("https://api.github.com/search/issues");
  url.searchParams.set("q", searchQuery);
  url.searchParams.set("sort", "best-match");
  url.searchParams.set("order", "desc");
  url.searchParams.set("per_page", "10");

  const data = await ghRequest<{ items: Array<any> }>(accessToken, url.toString());
  const items = data.items || [];

  return items
    .slice(0, 3)
    .map((item) => ({
      number: item.number,
      title: item.title,
      body: item.body,
      html_url: item.html_url,
      state: item.state,
      user: { login: item.user?.login ?? "unknown" },
      created_at: item.created_at,
      updated_at: item.updated_at
    }));
}

