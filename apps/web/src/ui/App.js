import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React from "react";
import { Link, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import DeveloperView from "./views/DeveloperView.js";
import IntelligenceView from "./views/IntelligenceView.js";
import LoginView from "./views/LoginView.js";
import ProjectView from "./views/ProjectView.js";
import { api } from "./api.js";
import { getSkipLogin, useMe } from "./auth.js";
const THEME_STORAGE_KEY = "dil_theme_mode";
function getInitialTheme() {
    if (typeof window === "undefined")
        return "dark";
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light")
        return stored;
    return window.matchMedia?.("(prefers-color-scheme: light)")?.matches ? "light" : "dark";
}
export default function App() {
    const { me, refresh } = useMe();
    const nav = useNavigate();
    const [theme, setTheme] = React.useState(() => getInitialTheme());
    React.useEffect(() => {
        if (getSkipLogin())
            return;
        if (me.kind === "authed")
            return;
        if (me.kind === "anon")
            nav("/login");
    }, [me.kind, nav]);
    React.useEffect(() => {
        if (typeof document === "undefined")
            return;
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, theme);
        }
        catch {
            // ignore
        }
    }, [theme]);
    return (_jsxs("div", { className: "shell", children: [_jsxs("div", { className: "topbar", children: [_jsxs("div", { className: "topbarLeft", children: [_jsx("button", { type: "button", className: "iconButton", "aria-label": `Switch to ${theme === "dark" ? "light" : "dark"} mode`, title: `Switch to ${theme === "dark" ? "light" : "dark"} mode`, onClick: () => setTheme((t) => (t === "dark" ? "light" : "dark")), children: theme === "dark" ? "Light" : "Dark" }), _jsxs(Link, { to: "/", className: "brand", children: [_jsx("div", { className: "brandTitle", children: "Developer Intelligence Layer" }), _jsx("div", { className: "brandSub", children: "Mirror for code + developer behavior" })] })] }), _jsx("div", { className: "pill", children: me.kind === "authed" ? (_jsxs(_Fragment, { children: [_jsx("span", { className: "pillMuted", children: "GitHub" }), _jsx("span", { style: { fontWeight: 800 }, children: me.user?.login }), _jsx("button", { onClick: async () => {
                                        await api.logout();
                                        await refresh();
                                        nav("/login");
                                    }, className: "pillButton", children: "Logout" })] })) : (_jsxs(_Fragment, { children: [_jsx("span", { className: "pillMuted", children: "GitHub" }), _jsx("span", { className: "pillMuted", children: "not connected" }), _jsx("a", { href: api.githubLoginUrl(), className: "pillButton", style: { textDecoration: "none" }, children: "Connect" })] })) }), _jsxs("nav", { className: "nav", children: [_jsx(NavLink, { to: "/", end: true, className: ({ isActive }) => (isActive ? "active" : ""), children: "Project" }), _jsx(NavLink, { to: "/developer", className: ({ isActive }) => (isActive ? "active" : ""), children: "Developer" }), _jsx(NavLink, { to: "/intelligence", className: ({ isActive }) => (isActive ? "active" : ""), children: "Intelligence" }), _jsx(NavLink, { to: "/login", className: ({ isActive }) => (isActive ? "active" : ""), children: "Login" })] })] }), _jsx("div", { className: "panel", children: _jsxs(Routes, { children: [_jsx(Route, { path: "/", element: _jsx(ProjectView, {}) }), _jsx(Route, { path: "/developer", element: _jsx(DeveloperView, {}) }), _jsx(Route, { path: "/intelligence", element: _jsx(IntelligenceView, {}) }), _jsx(Route, { path: "/login", element: _jsx(LoginView, {}) })] }) })] }));
}
