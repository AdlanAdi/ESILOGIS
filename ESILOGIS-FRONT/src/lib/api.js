// src/lib/api.js — Single fetch wrapper for all table/API calls.
// - Base URL from env (defaults to http://localhost:3001)
// - Auto-attaches Bearer token from localStorage
// - JSON request/response, throws normalized error on non-2xx

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

function getToken() {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("token");
}

function buildHeaders(customHeaders = {}) {
    const headers = { "Content-Type": "application/json", ...customHeaders };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
}

function parseError(response) {
    const status = response.status;
    let message = "Request failed";
    return response
        .json()
        .then((data) => {
            message = data?.message || data?.error || message;
            const err = new Error(message);
            err.status = status;
            err.data = data;
            throw err;
        })
        .catch(() => {
            const err = new Error(message);
            err.status = status;
            throw err;
        });
}

/**
 * Core request function.
 * @param {string} path — e.g. "/api/intervention?page=1&limit=20"
 * @param {RequestInit} options — fetch options (method, body, etc.)
 * @returns {Promise<any>} parsed JSON data
 */
export async function apiRequest(path, options = {}) {
    const url = `${API_BASE}${path}`;
    const response = await fetch(url, {
        ...options,
        headers: buildHeaders(options.headers),
    });

    if (!response.ok) {
        await parseError(response);
    }

    // 204 No Content
    if (response.status === 204) return null;

    return response.json();
}

/**
 * Convenience helpers
 */
export const api = {
    get: (path) => apiRequest(path, { method: "GET" }),
    post: (path, body) =>
        apiRequest(path, { method: "POST", body: JSON.stringify(body) }),
    put: (path, body) =>
        apiRequest(path, { method: "PUT", body: JSON.stringify(body) }),
    patch: (path, body) =>
        apiRequest(path, { method: "PATCH", body: JSON.stringify(body) }),
    delete: (path) => apiRequest(path, { method: "DELETE" }),
};

/**
 * Build a query string from an object, skipping undefined/null/empty.
 * @param {Record<string, any>} params
 * @returns {string} "?key=val&..." or ""
 */
export function buildQuery(params = {}) {
    const usp = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== "") {
            usp.append(key, String(value));
        }
    }
    const qs = usp.toString();
    return qs ? `?${qs}` : "";
}

export { API_BASE };