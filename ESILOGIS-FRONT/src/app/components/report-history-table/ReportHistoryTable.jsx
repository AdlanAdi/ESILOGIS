"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { DataTableShell, StatusBadge } from "@/components/table";
import { useServerTable } from "@/hooks/useServerTable";

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}

function equipmentLabel(row) {
    if (!row.equipment) return "—";
    const code = row.equipment.inventoryCode ?? "";
    const name = row.equipment.type?.name ?? "";
    return [code, name].filter(Boolean).join(" - ") || "—";
}

/**
 * The signed-in user's reported interventions, with server-side pagination,
 * search and sorting. Previously this component downloaded every report and
 * paged locally.
 */
export default function ReportHistoryTable() {
    const [isMobile, setIsMobile] = useState(false);

    const table = useServerTable({
        endpoint: "/api/intervention/my-reported",
        defaultSort: "createdAt",
        defaultDir: "desc",
        defaultLimit: 20,
    });

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth < 768);
        onResize();
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    const columns = useMemo(
        () => [
            {
                id: "createdAt",
                name: "Date",
                selector: (row) => formatDate(row.createdAt),
                sortable: true,
                width: "120px",
            },
            {
                id: "description",
                name: "Description",
                selector: (row) => row.description ?? "—",
                sortable: false,
                grow: 2,
                wrap: true,
            },
            {
                id: "equipment",
                name: "Equipment",
                selector: equipmentLabel,
                sortable: false,
                hide: "md",
            },
            {
                id: "location",
                name: "Location",
                selector: (row) => row.location?.name ?? "—",
                sortable: false,
                hide: "lg",
            },
            {
                id: "priority",
                name: "Priority",
                selector: (row) => row.priority ?? "—",
                sortable: true,
                width: "110px",
            },
            {
                id: "status",
                name: "Status",
                sortable: true,
                width: "140px",
                cell: (row) => <StatusBadge status={row.status} />,
            },
        ],
        []
    );

    if (isMobile) {
        return (
            <div className="w-full">
                <input
                    type="text"
                    value={table.search}
                    onChange={(event) => table.setSearch(event.target.value)}
                    placeholder="Search reports…"
                    className="w-full mb-3 px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    aria-label="Search reports"
                />

                {table.error && (
                    <p className="text-sm text-red-600 mb-3">
                        {table.error}{" "}
                        <button type="button" className="underline" onClick={table.refetch}>
                            Retry
                        </button>
                    </p>
                )}

                {table.loading ? (
                    <p className="py-8 text-center text-gray-500">Loading…</p>
                ) : table.rows.length === 0 ? (
                    <p className="py-8 text-center text-gray-500">No reports yet.</p>
                ) : (
                    <div className="divide-y divide-gray-200 bg-white rounded-lg border border-gray-200">
                        {table.rows.map((row) => (
                            <div key={row.id} className="p-4">
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-sm text-gray-500">
                                        {formatDate(row.createdAt)}
                                    </span>
                                    <StatusBadge status={row.status} />
                                </div>
                                <p className="mt-1 text-gray-800">{row.description}</p>
                                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-gray-500">
                                    <span>{equipmentLabel(row)}</span>
                                    <span>{row.location?.name ?? "—"}</span>
                                    {row.priority && (
                                        <span className="px-2 py-0.5 rounded-full text-xs border border-gray-300 bg-gray-100">
                                            {row.priority}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {table.totalPages > 1 && (
                    <div className="flex items-center justify-between mt-4">
                        <button
                            type="button"
                            onClick={() => table.setPage(table.page - 1)}
                            disabled={table.page === 1}
                            className="px-3 py-1.5 text-sm border rounded disabled:opacity-40"
                        >
                            Previous
                        </button>
                        <span className="text-sm text-gray-600">
                            Page {table.page} of {table.totalPages}
                        </span>
                        <button
                            type="button"
                            onClick={() => table.setPage(table.page + 1)}
                            disabled={table.page === table.totalPages}
                            className="px-3 py-1.5 text-sm border rounded disabled:opacity-40"
                        >
                            Next
                        </button>
                    </div>
                )}
            </div>
        );
    }

    return (
        <DataTableShell
            columns={columns}
            rows={table.rows}
            total={table.total}
            page={table.page}
            limit={table.limit}
            onPageChange={table.setPage}
            onLimitChange={table.setLimit}
            loading={table.loading}
            error={table.error}
            search={table.search}
            onSearch={table.setSearch}
            sort={table.sort}
            dir={table.dir}
            onSort={table.setSort}
            onRefresh={table.refetch}
            emptyMessage="No reports yet"
            emptyIcon={FileText}
            hideToolbar={false}
        />
    );
}