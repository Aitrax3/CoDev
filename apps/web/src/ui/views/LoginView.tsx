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

  return (
      <div>
        <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>Sign in</div>
      <div style={{ color: "var(--muted)" }}>
        Connect GitHub to browse and clone repositories directly. You can also continue without GitHub and add repos via local paths.
      </div>

      <Section title="GitHub">
        {me.kind === "authed" ? (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ color: "var(--muted)" }}>
              Connected as <span style={{ fontWeight: 700, color: "var(--textStrong)" }}>{me.user?.login}</span>
            </div>
            <Button
              onClick={async () => {
                await api.logout();
                await refresh();
              }}
            >
              Logout
            </Button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {me.kind === "anon" && me.githubConfigured === false ? (
              <div style={{ color: "#7a1b1b" }}>
                GitHub OAuth is not configured on the API. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, then restart the API.
              </div>
            ) : (
              <a href={api.githubLoginUrl()} style={{ textDecoration: "none" }}>
                <Button>Connect GitHub</Button>
              </a>
            )}
          </div>
        )}
      </Section>

      <Section title="Local-only mode">
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={skip}
            onChange={(e) => {
              setSkip(e.target.checked);
              setSkipLogin(e.target.checked);
            }}
          />
          <span style={{ color: "var(--muted)" }}>Skip this page next time</span>
        </label>
        <div style={{ marginTop: 10, color: "var(--muted)" }}>Go to the Project view and add a repository path.</div>
      </Section>
    </div>
  );
}
