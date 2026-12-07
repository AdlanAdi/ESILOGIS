"use client";

import { useMemo, useState } from "react";
import { Bell, BellOff, CheckCheck, Check } from "lucide-react";
import { DataTableShell } from "@/components/table";
import { StatusBadge } from "@/components/table";
import { useServerTable } from "@/hooks/useServerTable";
import { api } from "@/lib/api";

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function rowText(row) {
    return row.message ?? row.description ?? "—";
}

function rowDate(row) {
    return row.createdAt ?? row.date;
}

/**
 * Notifications table.
 *
 * Two modes:
 *  - Embedded (`notifications` prop provided): renders exactly those rows with
 *    no toolbar, no fetching and no pagination. Used by the Dashboard widget,
 *    which passes recent interventions.
 *  - Standalone (no prop): fetches the current user's notifications from
 *    /api/notifications with server-side pagination, search and unread filter.
 */
export default function NotificationsTable({
    notifications,
    hideFilters = false,
    showPagination = true,
    onScanClick, // accepted for backwards compatibility with the pages
}) {
    const embedded = Array.isArray(notifications);
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [message, setMessage] = useState({ type: null, text: "" });
    const [busy, setBusy] = useState(false);

    const table = useServerTable({
        endpoint: "/api/notifications",
        defaultLimit: 20,
        defaultSort: "createdAt",
        defaultDir: "desc",
        filters: { unread: unreadOnly ? "true" : undefined },
        enabled: !embedded,
    });

    const rows = embedded ? notifications : table.rows;
    const unreadCount = embedded
        ? rows.filter((row) => row.read === false || row.isRead === false).length
        : table.meta?.unread ?? 0;

    async function markRead(row) {
        if (embedded) return;
        setBusy(true);
        try {
            await api.patch(`/api/notifications/${row.id}/read`);
            table.refetch();
            window.dispatchEvent(new Event("notifications:changed"));
        } catch (error) {
            setMessage({ type: "error", text: error.message });
        } finally {
            setBusy(false);
        }
    }

    async function markAllRead() {
        if (embedded) return;
        setBusy(true);
        try {
            const result = await api.patch("/api/notifications/read-all");
            setMessage({
                type: "success",
                text: result?.message ?? "All notifications marked as read.",
            });
            table.refetch();
            window.dispatchEvent(new Event("notifications:changed"));
        } catch (error) {
            setMessage({ type: "error", text: error.message });
        } finally {
            setBusy(false);
        }
    }

    const columns = useMemo(() => {
        const base = [
            {
                id: "createdAt",
                name: "Date",
                selector: (row) => formatDate(rowDate(row)),
                sortable: !embedded,
                width: "190px",
            },
            {
                id: "message",
                name: "Description",
                selector: (row) => rowText(row),
                sortable: false,
                wrap: true,
                grow: 3,
            },
        ];

        if (embedded) {
            base.push({
                id: "status",
                name: "Status",
                sortable: false,
                width: "130px",
                cell: (row) =>
                    row.status ? (
                        <StatusBadge status={row.status} />
                    ) : row.read !== undefined ? (
                        <StatusBadge status={row.read ? "READ" : "UNREAD"} />
                    ) : (
                        <span className="text-xs text-gray-400">—</span>
                    ),
            });
            return base;
        }

        base.push(
            {
                id: "read",
                name: "Status",
                sortable: false,
                width: "120px",
                cell: (row) => (
                    <StatusBadge status={row.read ? "READ" : "UNREAD"} />
                ),
            },
            {
                id: "__actions",
                name: "",
                width: "64px",
                sortable: false,
                cell: (row) =>
                    row.read ? null : (
                        <button
                            type="button"
                            onClick={() => markRead(row)}
                            disabled={busy}
                            title="Mark as read"
                            className="p-1.5 rounded-md hover:bg-gray-100 text-gray-500 disabled:opacity-40"
                        >
                            <Check className="w-4 h-4" />
                        </button>
                    ),
            }
        );

        return base;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [embedded, busy]);

    const toolbarFilters = embedded || hideFilters ? null : (
        <button
            type="button"
            onClick={() => setUnreadOnly((value) => !value)}
            className={`px-3 py-2 text-sm rounded-lg border flex items-center gap-1.5 ${
                unreadOnly
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            }`}
            aria-pressed={unreadOnly}
        >
            {unreadOnly ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            Unread only
            {unreadCount > 0 && (
                <span
                    className={`ml-1 px-1.5 py-0.5 rounded-full text-xs ${
                        unreadOnly ? "bg-white/20" : "bg-blue-100 text-blue-700"
                    }`}
                >
                    {unreadCount}
                </span>
            )}
        </button>
    );

    const toolbarActions =
        embedded || hideFilters ? null : (
            <button
                type="button"
                onClick={markAllRead}
                disabled={busy || unreadCount === 0}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
                <CheckCheck className="w-4 h-4" />
                Mark all read
            </button>
        );

    return (
        <div className="w-full font-outfit">
            {message.text && (
                <div
                    className={`mb-3 px-4 py-2 rounded-lg text-sm border ${
                        message.type === "error"
                            ? "bg-red-50 border-red-200 text-red-700"
                            : "bg-green-50 border-green-200 text-green-700"
                    }`}
                    role="alert"
                >
                    {message.text}
                </div>
            )}

            <DataTableShell
                title={embedded ? undefined : "Notifications"}
                columns={columns}
                rows={rows}
                total={embedded ? rows.length : table.total}
                page={embedded ? 1 : table.page}
                limit={embedded ? rows.length || 1 : table.limit}
                onPageChange={embedded ? undefined : table.setPage}
                onLimitChange={embedded ? undefined : table.setLimit}
                loading={embedded ? false : table.loading}
                error={embedded ? null : table.error}
                search={embedded ? "" : table.search}
                onSearch={embedded ? undefined : table.setSearch}
                sort={embedded ? undefined : table.sort}
                dir={embedded ? undefined : table.dir}
                onSort={embedded ? undefined : table.setSort}
                onRefresh={embedded ? undefined : table.refetch}
                emptyMessage="No notifications yet"
                emptyIcon={BellOff}
                toolbarFilters={toolbarFilters}
                toolbarActions={toolbarActions}
                hideToolbar={embedded || (hideFilters && !showPagination)}
                showPagination={!embedded && showPagination && !hideFilters}
                density="compact"
            />
        </div>
    );
}