"use client";

// Shared accessor for reference lists (locations, departments, equipment
// types, technicians). SWR dedupes concurrent mounts and keeps the data warm
// for the interval configured in the root layout, so forms that open one after
// another do not refetch the same list.

import { useMemo } from "react";
import useSWR from "swr";
import { unwrapList } from "@/lib/api";

export function useStaticList(path) {
    const { data, error, isLoading, mutate } = useSWR(path);
    const items = useMemo(() => unwrapList(data), [data]);

    return { items, error, isLoading, mutate };
}
