"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Plus, Trash2, X } from "lucide-react";
import { createPortal } from "react-dom";
import { DataTableShell, RowActions, StatusBadge } from "@/components/table";
import { useServerTable } from "@/hooks/useServerTable";
import { api } from "@/lib/api";

const STATUS_OPTIONS = [
    { value: "", label: "All" },
    { value: "IN_SERVICE", label: "In Service" },
    { value: "OUT_OF_SERVICE", label: "Out of Service" },
    { value: "UNDER_MAINTENANCE", label: "Under Maintenance" },
    { value: "RETIRED", label: "Retired" },
];

const STATUS_LABELS = STATUS_OPTIONS.reduce((acc, option) => {
    if (option.value) acc[option.value] = option.label;
    return acc;
}, {});

function formatDate(value) {
    return value ? new Date(value).toLocaleDateString() : "—";
}

function Message({ type, children, onClose }) {
    if (!children) return null;
    const styles =
        type === "error"
            ? "bg-red-50 border-red-200 text-red-700"
            : "bg-green-50 border-green-200 text-green-700";

    return (
        <div
            className={`flex items-start justify-between gap-3 border px-4 py-3 rounded-lg mb-3 ${styles}`}
            role="alert"
        >
            <span className="text-sm">{children}</span>
            <button type="button" onClick={onClose} aria-label="Dismiss">
                <X className="w-4 h-4" />
            </button>
        </div>
    );
}

export default function EquipmentTable() {
    const router = useRouter();

    const [filterStatus, setFilterStatus] = useState("");
    const [selectedRows, setSelectedRows] = useState([]);
    const [statusModalOpen, setStatusModalOpen] = useState(false);
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [message, setMessage] = useState({ type: null, text: "" });

    const table = useServerTable({
        endpoint: "/api/equipment",
        defaultSort: "inventoryCode",
        defaultDir: "asc",
        filters: { status: filterStatus || undefined },
    });

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth < 768);
        onResize();
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    // Drop selections that are no longer on the visible page.
    useEffect(() => {
        setSelectedRows((previous) =>
            previous.filter((id) => table.rows.some((row) => row.id === id))
        );
    }, [table.rows]);

    const goToDetails = (id) =>
        router.push(`/admin/equipments/equipment-details?id=${id}`);
    const goToEdit = (id) =>
        router.push(`/admin/equipments/edit-equipment?id=${id}`);

    const toggleRow = (id) =>
        setSelectedRows((previous) =>
            previous.includes(id)
                ? previous.filter((rowId) => rowId !== id)
                : [...previous, id]
        );

    const allOnPageSelected =
        table.rows.length > 0 &&
        table.rows.every((row) => selectedRows.includes(row.id));

    const toggleAllOnPage = () =>
        setSelectedRows(allOnPageSelected ? [] : table.rows.map((row) => row.id));

    async function deleteByIds(ids) {
        setIsSubmitting(true);
        setMessage({ type: null, text: "" });

        const succeeded = [];
        const failed = [];

        for (const id of ids) {
            try {
                await api.delete(`/api/equipment/${id}`);
                succeeded.push(id);
            } catch {
                failed.push(id);
            }
        }

        if (succeeded.length) table.refetch();
        setSelectedRows((previous) => previous.filter((id) => !succeeded.includes(id)));

        setMessage(
            failed.length
                ? {
                      type: "error",
                      text: `Deleted ${succeeded.length} item(s); ${failed.length} failed.`,
                  }
                : {
                      type: "success",
                      text: `Deleted ${succeeded.length} item(s).`,
                  }
        );
        setIsSubmitting(false);
    }

    async function changeStatus(backendStatus) {
        setIsSubmitting(true);
        setMessage({ type: null, text: "" });

        const succeeded = [];
        const failed = [];

        for (const id of selectedRows) {
            try {
                await api.put(`/api/equipment/${id}`, { status: backendStatus });
                succeeded.push(id);
            } catch {
                failed.push(id);
            }
        }

        if (succeeded.length) table.refetch();
        setSelectedRows([]);
        setStatusModalOpen(false);

        setMessage(
            failed.length
                ? {
                      type: "error",
                      text: `Updated ${succeeded.length} item(s); ${failed.length} failed.`,
                  }
                : {
                      type: "success",
                      text: `Status changed to "${STATUS_LABELS[backendStatus]}" for ${succeeded.length} item(s).`,
                  }
        );
        setIsSubmitting(false);
    }

    const columns = useMemo(
        () => [
            {
                id: "select",
                name: (
                    <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleAllOnPage}
                        aria-label="Select all rows on this page"
                        className="h-4 w-4 rounded border-gray-300 text-blue-600"
                    />
                ),
                width: "48px",
                sortable: false,
                cell: (row) => (
                    <input
                        type="checkbox"
                        checked={selectedRows.includes(row.id)}
                        onChange={() => toggleRow(row.id)}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={`Select ${row.inventoryCode}`}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600"
                    />
                ),
            },
            {
                id: "inventoryCode",
                name: "Inventory Code",
                selector: (row) => row.inventoryCode,
                sortable: true,
                minWidth: "140px",
            },
            {
                id: "name",
                name: "Name",
                selector: (row) => row.type?.name ?? "—",
                sortable: false,
                hide: "md",
            },
            {
                id: "category",
                name: "Category",
                selector: (row) => row.type?.category ?? "—",
                sortable: false,
                hide: "md",
            },
            {
                id: "status",
                name: "Status",
                sortable: true,
                cell: (row) => <StatusBadge status={row.status} />,
            },
            {
                id: "location",
                name: "Location",
                selector: (row) => row.location?.name ?? "—",
                sortable: false,
                hide: "lg",
            },
            {
                id: "acquisitionDate",
                name: "Acquired",
                selector: (row) => formatDate(row.acquisitionDate),
                sortable: false,
                hide: "lg",
            },
            {
                id: "commissionDate",
                name: "Commissioned",
                selector: (row) => formatDate(row.commissionDate),
                sortable: false,
                hide: "lg",
            },
        ],
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [table.rows, selectedRows, allOnPageSelected]
    );

    const rowActions = (row) => [
        { label: "View", icon: Eye, onClick: () => goToDetails(row.id) },
        { label: "Edit", icon: Pencil, onClick: () => goToEdit(row.id) },
        {
            label: "Delete",
            icon: Trash2,
            danger: true,
            confirm: `Delete equipment ${row.inventoryCode}?`,
            onClick: () => deleteByIds([row.id]),
        },
    ];

    const toolbarFilters = (
        <select
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Filter by status"
        >
            {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    );

    const toolbarActions = (
        <button
            type="button"
            onClick={() => router.push("/admin/equipments/add-equipment")}
            className="px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1.5"
        >
            <Plus className="w-4 h-4" />
            Add Equipment
        </button>
    );

    return (
        <div className="w-full font-outfit">
            <Message
                type={message.type}
                onClose={() => setMessage({ type: null, text: "" })}
            >
                {message.text}
            </Message>

            {selectedRows.length > 0 && (
                <div className="flex flex-wrap items-center gap-4 bg-blue-50 border border-blue-200 rounded-lg px-4 py-2 mb-3">
                    <span className="text-sm text-blue-800">
                        {selectedRows.length} selected
                    </span>
                    <button
                        type="button"
                        onClick={() => setStatusModalOpen(true)}
                        className="text-sm text-blue-700 hover:text-blue-900"
                    >
                        Set status
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteConfirmOpen(true)}
                        className="text-sm text-red-600 hover:text-red-800"
                    >
                        Delete selected
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedRows([])}
                        className="text-sm text-gray-500 hover:text-gray-700 ml-auto"
                    >
                        Clear
                    </button>
                </div>
            )}

            {isMobile ? (
                <MobileList
                    rows={table.rows}
                    loading={table.loading}
                    error={table.error}
                    onRetry={table.refetch}
                    selectedRows={selectedRows}
                    onToggle={toggleRow}
                    actions={rowActions}
                    search={table.search}
                    onSearch={table.setSearch}
                    filters={toolbarFilters}
                    toolbarActions={toolbarActions}
                    page={table.page}
                    total={table.total}
                    limit={table.limit}
                    onPageChange={table.setPage}
                />
            ) : (
                <DataTableShell
                    title="Equipments"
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
                    actions={rowActions}
                    emptyMessage="No equipment found"
                    toolbarFilters={toolbarFilters}
                    toolbarActions={toolbarActions}
                    onRowClick={(row) => goToDetails(row.id)}
                />
            )}

            {deleteConfirmOpen &&
                createPortal(
                    <ConfirmDialog
                        title="Confirm deletion"
                        body={`Delete ${selectedRows.length} selected equipment item(s)? This cannot be undone.`}
                        confirmLabel={isSubmitting ? "Deleting…" : "Delete"}
                        confirmClass="bg-red-600 hover:bg-red-700"
                        disabled={isSubmitting}
                        onCancel={() => setDeleteConfirmOpen(false)}
                        onConfirm={() => {
                            setDeleteConfirmOpen(false);
                            deleteByIds(selectedRows);
                        }}
                    />,
                    document.body
                )}

            {statusModalOpen &&
                createPortal(
                    <div className="fixed inset-0 z-[9999] bg-black/30 backdrop-blur-sm flex items-center justify-center">
                        <div className="bg-white rounded-lg shadow-xl max-w-sm w-full mx-4 p-6">
                            <h2 className="text-lg font-semibold mb-4">
                                Change status for {selectedRows.length} item(s)
                            </h2>
                            <div className="space-y-1">
                                {STATUS_OPTIONS.filter((option) => option.value).map(
                                    (option) => (
                                        <button
                                            key={option.value}
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() => changeStatus(option.value)}
                                            className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 disabled:opacity-50"
                                        >
                                            {option.label}
                                        </button>
                                    )
                                )}
                            </div>
                            <div className="flex justify-end mt-4">
                                <button
                                    type="button"
                                    onClick={() => setStatusModalOpen(false)}
                                    className="px-4 py-2 text-sm bg-gray-200 rounded hover:bg-gray-300"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}

function ConfirmDialog({ title, body, confirmLabel, confirmClass, disabled, onCancel, onConfirm }) {
    return (
        <div className="fixed inset-0 z-[9999] bg-black/30 backdrop-blur-sm flex items-center justify-center">
            <div className="bg-white rounded-lg shadow-xl max-w-sm w-full mx-4 p-6">
                <h2 className="text-lg font-semibold mb-2">{title}</h2>
                <p className="text-sm text-gray-600">{body}</p>
                <div className="flex justify-end gap-3 mt-5">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-4 py-2 text-sm bg-gray-200 rounded hover:bg-gray-300"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={disabled}
                        onClick={onConfirm}
                        className={`px-4 py-2 text-sm text-white rounded disabled:opacity-50 ${confirmClass}`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

function MobileList({
    rows,
    loading,
    error,
    onRetry,
    selectedRows,
    onToggle,
    actions,
    search,
    onSearch,
    filters,
    toolbarActions,
    page,
    total,
    limit,
    onPageChange,
}) {
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return (
        <div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
                <input
                    type="text"
                    value={search}
                    onChange={(event) => onSearch(event.target.value)}
                    placeholder="Search…"
                    className="flex-1 min-w-[140px] px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    aria-label="Search"
                />
                {filters}
                {toolbarActions}
            </div>

            {error && (
                <div className="text-sm text-red-600 mb-3">
                    {error}{" "}
                    <button type="button" className="underline" onClick={onRetry}>
                        Retry
                    </button>
                </div>
            )}

            {loading ? (
                <p className="py-8 text-center text-gray-500">Loading…</p>
            ) : rows.length === 0 ? (
                <p className="py-8 text-center text-gray-500">No equipment found.</p>
            ) : (
                <div className="space-y-2">
                    {rows.map((equipment) => (
                        <div
                            key={equipment.id}
                            className="bg-white border border-gray-200 rounded-lg p-4"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3">
                                    <input
                                        type="checkbox"
                                        checked={selectedRows.includes(equipment.id)}
                                        onChange={() => onToggle(equipment.id)}
                                        aria-label={`Select ${equipment.inventoryCode}`}
                                        className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600"
                                    />
                                    <div>
                                        <p className="font-medium text-gray-900">
                                            {equipment.inventoryCode}
                                        </p>
                                        <p className="text-sm text-gray-600">
                                            {equipment.type?.name ?? "—"} ·{" "}
                                            {equipment.type?.category ?? "—"}
                                        </p>
                                        <p className="text-sm text-gray-500">
                                            {equipment.location?.name ?? "—"}
                                        </p>
                                    </div>
                                </div>
                                <RowActions actions={actions(equipment)} row={equipment} />
                            </div>

                            <div className="mt-3 flex items-center justify-between">
                                <StatusBadge status={equipment.status} />
                                <span className="text-xs text-gray-500">
                                    Acquired {formatDate(equipment.acquisitionDate)}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4">
                    <button
                        type="button"
                        onClick={() => onPageChange(page - 1)}
                        disabled={page === 1}
                        className="px-3 py-1.5 text-sm border rounded disabled:opacity-40"
                    >
                        Previous
                    </button>
                    <span className="text-sm text-gray-600">
                        Page {page} of {totalPages}
                    </span>
                    <button
                        type="button"
                        onClick={() => onPageChange(page + 1)}
                        disabled={page === totalPages}
                        className="px-3 py-1.5 text-sm border rounded disabled:opacity-40"
                    >
                        Next
                    </button>
                </div>
            )}
        </div>
    );
}