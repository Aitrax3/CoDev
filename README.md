# Developer Intelligence Layer (MVP)

Minimal “mirror” for code + developer behavior across local Git repositories.

## Prereqs
- Node.js (tested with Node 24)
- `git` available on PATH

## Setup
```bash
npm install
```

## Run
Terminal 1:
```bash
npm -w @dil/api run dev
```

Terminal 2:
```bash
npm -w @dil/web run dev
```

Open `http://127.0.0.1:5173`.

## Config
- API listens on `http://127.0.0.1:8787` by default.
- SQLite path default: `data/devint.db` (override with `DB_PATH`).
- Web can override API base via `VITE_API_BASE`.

### GitHub OAuth2 (optional)
Create a GitHub OAuth App (GitHub → Settings → Developer settings → OAuth Apps) with:
- **Homepage URL**: `http://127.0.0.1:5173`
- **Authorization callback URL**: `http://127.0.0.1:8787/auth/github/callback`

Then set env vars:
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_CALLBACK_URL` (default: `http://127.0.0.1:8787/auth/github/callback`)
- `WEB_BASE` (default: `http://127.0.0.1:5173`)
- `REPO_STORE_PATH` (default: `data/repos`), used for “Clone & add”

Then open the Web app and use “Connect GitHub” in the Developer view.
