// src/lib/api.js — Single fetch wrapper for all table/API calls.
// - Base URL from env (defaults to http://localhost:3001)
// - Auto-attaches the Bearer token from sessionStorage (the store the app uses)
// - JSON request/response, throws a normalized error on non-2xx

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

function getToken() {
    if (typeof window === "undefined") return null;
    // The login flow writes to sessionStorage; localStorage is kept as a
    // fallback so older tabs that still hold a token keep working.
    return (
        sessionStorage.getItem("token") ??
        localStorage.getItem("token")
    );
}

function buildHeaders(customHeaders = {}) {
    const headers = { "Content-Type": "application/json", ...customHeaders };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
}

async function throwForResponse(response) {
    let message = `Request failed (${response.status})`;
    let data = null;
    try {
        data = await response.json();
        message = data?.message || data?.error || message;
    } catch {
        // Non-JSON error body (proxy, gateway, etc.) — keep the status message.
    }
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
}

/**
 * Core request function.
 * @param {string} path — e.g. "/api/intervention?page=1&limit=20"
 * @param {RequestInit} options — fetch options (method, body, etc.)
 * @returns {Promise<any>} parsed JSON data
 */
export async function apiRequest(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: buildHeaders(options.headers),
    });

    if (!response.ok) {
        await throwForResponse(response);
    }

    if (response.status === 204) return null;

    return response.json();
}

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
 * Default SWR fetcher. Keys are API paths such as "/api/location", so the
 * same token handling and error normalization as the rest of the app applies.
 */
export const fetcher = (path) => apiRequest(path);

/**
 * Normalize the two list shapes the API returns: a bare array, or
 * { success, data: [...] }.
 */
export function unwrapList(data) {
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.data)) return data.data;
    return [];
}

/**
 * Build a query string from an object, skipping undefined/null/empty values.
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