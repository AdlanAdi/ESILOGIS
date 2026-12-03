"use client";

// Current-user hydration for the client.
//
// The login flow writes the session user (id, email, role, names, personId)
// to sessionStorage. OAuth redirects and older tabs may only have a token, so
// this hook falls back to a single GET /auth/me. A module-level promise
// dedupes that fallback when several components mount at the same time.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const STORAGE_KEY = "user";

let inflight = null;

export function readStoredUser() {
    if (typeof window === "undefined") return null;
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export function storeUser(user) {
    if (typeof window === "undefined" || !user) return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function clearStoredUser() {
    if (typeof window === "undefined") return;
    sessionStorage.removeItem(STORAGE_KEY);
}

/**
 * Fetch the signed-in user once and cache the result in sessionStorage.
 * Concurrent callers share the same promise.
 */
export function fetchCurrentUser() {
    if (!inflight) {
        inflight = api
            .get("/auth/me")
            .then((response) => {
                const user = response?.user ?? response;
                storeUser(user);
                return user;
            })
            .finally(() => {
                inflight = null;
            });
    }
    return inflight;
}

export function useCurrentUser() {
    const [user, setUser] = useState(() => readStoredUser());
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        const stored = readStoredUser();

        // Login already stored the full object; no request needed.
        if (stored?.id) {
            setUser(stored);
            return;
        }

        let alive = true;
        setLoading(true);

        fetchCurrentUser()
            .then((fresh) => {
                if (alive) setUser(fresh);
            })
            .catch((err) => {
                if (alive) setError(err);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });

        return () => {
            alive = false;
        };
    }, []);

    return { user, loading, error };
}
