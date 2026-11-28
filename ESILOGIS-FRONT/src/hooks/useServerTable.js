// src/hooks/useServerTable.js — Server-side table state + fetch logic.
// Wraps pagination, search, sorting, and loading/error states.
// Returns: { rows, total, page, limit, setPage, setLimit, search, setSearch, sort, setSort, loading, error, refetch }

import { useState, useEffect, useCallback, useRef } from "react";
import { api, buildQuery } from "@/lib/api";

const DEBOUNCE_MS = 300;

export function useServerTable({
    endpoint,                 // e.g. "/api/intervention"
    defaultLimit = 50,
    defaultSort = "createdAt",
    defaultDir = "desc",
    mapResponse = (r) => r,   // optional: transform response.data before setting rows
    enabled = true,           // pause fetching (e.g. until filters ready)
}) {
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(defaultLimit);
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState(defaultSort);
    const [dir, setDir] = useState(defaultDir);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Debounced search: wait for user to stop typing
    const searchRef = useRef(search);
    const debounceTimer = useRef(null);

    useEffect(() => {
        searchRef.current = search;
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setPage(1); // reset to first page on new search
        }, DEBOUNCE_MS);
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, [search]);

    const buildParams = useCallback(() => ({
        page,
        limit,
        sort,
        dir,
        search: searchRef.current || undefined,
    }), [page, limit, sort, dir]);

    const fetchData = useCallback(async () => {
        if (!enabled) return;
        setLoading(true);
        setError(null);
        try {
            const qs = buildQuery(buildParams());
            const response = await api.get(`${endpoint}${qs}`);
            // Backend returns { success: true, data: [...], pagination: {...} }
            const data = response?.data ?? [];
            const pagination = response?.pagination ?? {};
            setRows(mapResponse(data));
            setTotal(pagination.total ?? data.length ?? 0);
        } catch (err) {
            setError(err.message ?? "Failed to load data");
            setRows([]);
            setTotal(0);
        } finally {
            setLoading(false);
        }
    }, [endpoint, buildParams, enabled, mapResponse]);

    // Initial load + whenever page/limit/sort/dir change
    // Search is debounced via the effect above (resets page -> triggers this)
    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const refetch = useCallback(() => fetchData(), [fetchData]);

    // Sorting helper: click same column toggles dir, new column defaults to asc
    const handleSort = useCallback((field) => {
        if (field === sort) {
            setDir((d) => (d === "asc" ? "desc" : "asc"));
        } else {
            setSort(field);
            setDir("asc");
        }
    }, [sort]);

    // Safe limit setter (respects backend cap)
    const handleLimitChange = useCallback((newLimit) => {
        const capped = Math.min(Math.max(1, newLimit), 100);
        setLimit(capped);
        setPage(1);
    }, []);

    return {
        // Data
        rows,
        total,
        // Pagination
        page,
        setPage,
        limit,
        setLimit: handleLimitChange,
        // Search
        search,
        setSearch,
        // Sorting
        sort,
        dir,
        setSort: handleSort,
        // State
        loading,
        error,
        // Actions
        refetch,
        // Derived
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
        hasNext: page * limit < total,
        hasPrev: page > 1,
    };
}