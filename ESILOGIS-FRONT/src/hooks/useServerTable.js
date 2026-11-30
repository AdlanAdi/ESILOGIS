// src/hooks/useServerTable.js — Server-side table state + fetch logic.
// Wraps pagination, debounced search, filters, sorting and loading/error state.
//
// Usage:
//   const table = useServerTable({ endpoint: "/api/equipment" });
//   const table = useServerTable({
//     endpoint: "/api/intervention",
//     defaultSort: "createdAt",
//     filters: { status: filterStatus === "All" ? undefined : filterStatus },
//   });
//
// The returned object can be spread into <DataTableShell {...table} />.

import { useState, useEffect, useCallback, useRef } from "react";
import { api, buildQuery } from "@/lib/api";

const DEBOUNCE_MS = 300;

export function useServerTable({
    endpoint,                 // e.g. "/api/intervention"
    defaultLimit = 50,
    defaultSort = "createdAt",
    defaultDir = "desc",
    filters,                  // extra query params, controlled by the caller
    params,                   // static extra query params (e.g. { typeId: 3 })
    mapResponse = (data) => data, // optional transform of response.data
    enabled = true,           // pause fetching (e.g. until ids are ready)
}) {
    const [rows, setRows] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [limit, setLimitState] = useState(defaultLimit);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [sort, setSort] = useState(defaultSort);
    const [dir, setDir] = useState(defaultDir);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [meta, setMeta] = useState(null);
    const [tick, setTick] = useState(0);

    // Debounce the search term; the request only fires once typing pauses.
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [search]);

    // Serialize the caller-controlled params so effects depend on values,
    // not on object identity (callers usually pass inline objects).
    const filtersKey = JSON.stringify(filters ?? {});
    const paramsKey = JSON.stringify(params ?? {});

    // Any change to the query inputs restarts at page 1.
    useEffect(() => {
        setPage(1);
    }, [debouncedSearch, filtersKey, paramsKey, sort, dir, limit]);

    // Keep the latest mapper without making it an effect dependency
    // (inline arrow functions change identity every render).
    const mapResponseRef = useRef(mapResponse);
    useEffect(() => {
        mapResponseRef.current = mapResponse;
    });

    const queryKey = JSON.stringify({
        endpoint,
        filters: filters ?? {},
        params: params ?? {},
        page,
        limit,
        sort,
        dir,
        search: debouncedSearch,
    });

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;

        (async () => {
            setLoading(true);
            setError(null);
            try {
                const qs = buildQuery({
                    ...(params ?? {}),
                    ...(filters ?? {}),
                    page,
                    limit,
                    sort,
                    dir,
                    search: debouncedSearch || undefined,
                });
                const response = await api.get(`${endpoint}${qs}`);
                if (cancelled) return;

                const data = Array.isArray(response?.data) ? response.data : [];
                setRows(mapResponseRef.current(data));
                setTotal(response?.pagination?.total ?? data.length);
                setMeta(response ?? null);
            } catch (err) {
                if (cancelled) return;
                setError(err.message ?? "Failed to load data");
                setRows([]);
                setTotal(0);
                setMeta(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
        // queryKey already encodes every value used above.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [queryKey, enabled, tick]);

    const refetch = useCallback(() => setTick((t) => t + 1), []);

    const setLimit = useCallback((newLimit) => {
        const capped = Math.min(Math.max(1, Number(newLimit) || 1), 100);
        setLimitState(capped);
    }, []);

    // Clicking the active column toggles direction; a new column starts asc.
    const handleSort = useCallback((field, direction) => {
        if (direction) {
            setSort(field);
            setDir(direction === "asc" ? "asc" : "desc");
            return;
        }
        if (field === sort) {
            setDir((d) => (d === "asc" ? "desc" : "asc"));
        } else {
            setSort(field);
            setDir("asc");
        }
    }, [sort]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
        rows,
        total,
        page,
        setPage,
        limit,
        setLimit,
        search,
        setSearch,
        sort,
        dir,
        setSort: handleSort,
        loading,
        error,
        meta,
        refetch,
        totalPages,
        hasNext: page * limit < total,
        hasPrev: page > 1,
    };
}