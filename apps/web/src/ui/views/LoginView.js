import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React from "react";
import { api } from "../api.js";
import { Button, Section } from "../components.js";
import { getSkipLogin, setSkipLogin, useMe } from "../auth.js";
export default function LoginView() {
    const { me, refresh } = useMe();
    const [skip, setSkip] = React.useState(getSkipLogin());
    React.useEffect(() => {
        setSkip(getSkipLogin());
    }, []);
    return (_jsxs("div", { children: [_jsx("div", { style: { fontSize: 18, fontWeight: 800, marginBottom: 8 }, children: "Sign in" }), _jsx("div", { style: { color: "var(--muted)" }, children: "Connect GitHub to browse and clone repositories directly. You can also continue without GitHub and add repos via local paths." }), _jsx(Section, { title: "GitHub", children: me.kind === "authed" ? (_jsxs("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }, children: [_jsxs("div", { style: { color: "var(--muted)" }, children: ["Connected as ", _jsx("span", { style: { fontWeight: 700, color: "var(--textStrong)" }, children: me.user?.login })] }), _jsx(Button, { onClick: async () => {
                                await api.logout();
                                await refresh();
                            }, children: "Logout" })] })) : (_jsx("div", { style: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }, children: me.kind === "anon" && me.githubConfigured === false ? (_jsx("div", { style: { color: "#7a1b1b" }, children: "GitHub OAuth is not configured on the API. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, then restart the API." })) : (_jsx("a", { href: api.githubLoginUrl(), style: { textDecoration: "none" }, children: _jsx(Button, { children: "Connect GitHub" }) })) })) }), _jsxs(Section, { title: "Local-only mode", children: [_jsxs("label", { style: { display: "flex", gap: 8, alignItems: "center" }, children: [_jsx("input", { type: "checkbox", checked: skip, onChange: (e) => {
                                    setSkip(e.target.checked);
                                    setSkipLogin(e.target.checked);
                                } }), _jsx("span", { style: { color: "var(--muted)" }, children: "Skip this page next time" })] }), _jsx("div", { style: { marginTop: 10, color: "var(--muted)" }, children: "Go to the Project view and add a repository path." })] })] }));
}
