import path from "node:path";
import fs from "node:fs/promises";

export type ApiConfig = {
  port: number;
  host: string;
  dbPath: string;
  webBase: string;
  repoStorePath: string;
  github?: {
    clientId: string;
    clientSecret: string;
    callbackUrl: string;
  };
};

export async function loadConfig(): Promise<ApiConfig> {
  const port = Number(process.env.PORT ?? 8787);
  const host = process.env.HOST ?? "127.0.0.1";
  const dbPath = process.env.DB_PATH ?? path.resolve(process.cwd(), "../../data/devint.db");
  const webBase = process.env.WEB_BASE ?? "http://127.0.0.1:5173";
  const repoStorePath = process.env.REPO_STORE_PATH ?? path.resolve(process.cwd(), "../../data/repos");
  await ensureDir(path.dirname(dbPath));
  await ensureDir(repoStorePath);

  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  const callbackUrl =
    process.env.GITHUB_CALLBACK_URL?.trim() ?? `http://${host}:${port}/auth/github/callback`;

  const github =
    clientId && clientSecret
      ? { clientId, clientSecret, callbackUrl }
      : undefined;

  return { port, host, dbPath, webBase, repoStorePath, github };
}

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}
