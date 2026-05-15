import React from "react";
import { api } from "./api.js";
export function useMe() {
    const [me, setMe] = React.useState({ kind: "loading" });
    async function refresh() {
        try {
            const res = await api.me();
            if (res.ok)
                setMe({ kind: "authed", user: res.user });
            else
                setMe({ kind: "anon", githubConfigured: res.githubConfigured });
        }
        catch {
            setMe({ kind: "anon" });
        }
    }
    React.useEffect(() => {
        refresh();
    }, []);
    return { me, refresh };
}
export function getSkipLogin() {
    return localStorage.getItem("dil_skip_login") === "1";
}
export function setSkipLogin(value) {
    localStorage.setItem("dil_skip_login", value ? "1" : "0");
}
