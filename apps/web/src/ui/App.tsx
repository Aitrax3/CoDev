import React from "react";
import { Link, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import DeveloperView from "./views/DeveloperView.js";
import IntelligenceView from "./views/IntelligenceView.js";
import LoginView from "./views/LoginView.js";
import ProjectView from "./views/ProjectView.js";
import { api } from "./api.js";
import { getSkipLogin, useMe } from "./auth.js";

type ThemeMode = "dark" | "light";
const THEME_STORAGE_KEY = "dil_theme_mode";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia?.("(prefers-color-scheme: light)")?.matches ? "light" : "dark";
}

export default function App() {
  const { me, refresh } = useMe();
  const nav = useNavigate();
  const [theme, setTheme] = React.useState<ThemeMode>(() => getInitialTheme());

  React.useEffect(() => {
    if (getSkipLogin()) return;
    if (me.kind === "authed") return;
    if (me.kind === "anon") nav("/login");
  }, [me.kind, nav]);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  return (
    <div className="shell">
      <div className="topbar">
        <div className="topbarLeft">
          <button
            type="button"
            className="iconButton"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          <Link to="/" className="brand">
            <div className="brandTitle">Developer Intelligence Layer</div>
            <div className="brandSub">Mirror for code + developer behavior</div>
          </Link>
        </div>
        <div className="pill">
          {me.kind === "authed" ? (
            <>
              <span className="pillMuted">GitHub</span>
              <span style={{ fontWeight: 800 }}>{me.user?.login}</span>
              <button
                onClick={async () => {
                  await api.logout();
                  await refresh();
                  nav("/login");
                }}
                className="pillButton"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <span className="pillMuted">GitHub</span>
              <span className="pillMuted">not connected</span>
              <a href={api.githubLoginUrl()} className="pillButton" style={{ textDecoration: "none" }}>
                Connect
              </a>
            </>
          )}
        </div>
        <nav className="nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            Project
          </NavLink>
          <NavLink to="/developer" className={({ isActive }) => (isActive ? "active" : "")}>
            Developer
          </NavLink>
          <NavLink to="/intelligence" className={({ isActive }) => (isActive ? "active" : "")}>
            Intelligence
          </NavLink>
          <NavLink to="/login" className={({ isActive }) => (isActive ? "active" : "")}>
            Login
          </NavLink>
        </nav>
      </div>

      <div className="panel">
        <Routes>
          <Route path="/" element={<ProjectView />} />
          <Route path="/developer" element={<DeveloperView />} />
          <Route path="/intelligence" element={<IntelligenceView />} />
          <Route path="/login" element={<LoginView />} />
        </Routes>
      </div>
    </div>
  );
}
