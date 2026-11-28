// src/components/table/DataTableShell.jsx — Wrapper around react-data-table-component.
// Provides: toolbar, search, server-side pagination, empty/error states, responsive.
// Usage:
/*
<DataTableShell
  title="Interventions"
  columns={columns}
  rows={rows}
  total={total}
  page={page}
  limit={limit}
  onPageChange={setPage}
  onLimitChange={setLimit}
  loading={loading}
  error={error}
  search={search}
  onSearch={setSearch}
  sort={sort}
  dir={dir}
  onSort={handleSort}
  actions={(row) => [
    { label: "Edit", onClick: () => ... },
    { label: "Delete", danger: true, onClick: () => ... },
  ]}
  rowKey="id"
  onRowClick={(row) => ...}
/>
*/

import React, { useMemo, useCallback } from "react";
import DataTable from "react-data-table-component";
import { Search, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { StatusBadge, StatusDot } from "./StatusBadge";
import { RowActions, DefaultRowActions } from "./RowActions";

function Toolbar({
    title,
    search,
    onSearch,
    limit,
    onLimitChange,
    loading,
    onRefresh,
    children, // extra buttons (e.g. "Add New")
}) {
    return (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 p-4 bg-white rounded-lg border border-gray-200">
            <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
                {children}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                {/* Search */}
                <div className="relative flex-1 max-w-xs">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Search…"
                        value={search}
                        onChange={(e) => onSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        aria-label="Search"
                    />
                </div>

                {/* Page size */}
                <select
                    value={limit}
                    onChange={(e) => onLimitChange(Number(e.target.value))}
                    className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                    aria-label="Rows per page"
                >
                    {[10, 20, 50, 100].map((l) => (
                        <option key={l} value={l}>
                            {l} / page
                        </option>
                    ))}
                </select>

                {/* Refresh */}
                <button
                    onClick={onRefresh}
                    disabled={loading}
                    className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    aria-label="Refresh"
                >
                    <RefreshCw
                        className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                    />
                    <span className="hidden sm:inline">Refresh</span>
                </button>
            </div>
        </div>
    );
}

function Pagination({
    page,
    totalPages,
    total,
    limit,
    onPageChange,
    onLimitChange,
}) {
    if (totalPages <= 1) return null;

    const pages = useMemo(() => {
        const result = [];
        const maxVisible = 5;
        let start = Math.max(1, page - Math.floor(maxVisible / 2));
        let end = Math.min(totalPages, start + maxVisible - 1);
        if (end - start + 1 < maxVisible) {
            start = Math.max(1, end - maxVisible + 1);
        }
        for (let i = start; i <= end; i++) result.push(i);
        return result;
    }, [page, totalPages]);

    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 p-4 bg-white rounded-lg border border-gray-200">
            <div className="text-sm text-gray-600">
                Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
            </div>

            <div className="flex items-center gap-1">
                <button
                    onClick={() => onPageChange(1)}
                    disabled={page === 1}
                    className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                    aria-label="First page"
                >
                    ««
                </button>
                <button
                    onClick={() => onPageChange(page - 1)}
                    disabled={page === 1}
                    className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                    aria-label="Previous page"
                >
                    «
                </button>

                {pages.map((p) => (
                    <button
                        key={p}
                        onClick={() => onPageChange(p)}
                        className={`px-3 py-1 text-sm rounded ${
                            p === page
                                ? "bg-blue-600 text-white border-blue-600"
                                : "border-gray-300 hover:bg-gray-50"
                        }`}
                        aria-current={p === page ? "page" : undefined}
                    >
                        {p}
                    </button>
                ))}

                <button
                    onClick={() => onPageChange(page + 1)}
                    disabled={page === totalPages}
                    className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                    aria-label="Next page"
                >
                    »
                </button>
                <button
                    onClick={() => onPageChange(totalPages)}
                    disabled={page === totalPages}
                    className="px-2 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                    aria-label="Last page"
                >
                    »»
                </button>
            </div>
        </div>
    );
}

function EmptyState({ message = "No data found", icon }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-gray-500">
            {icon && <icon className="w-12 h-12 mb-3 opacity-50" />}
            <p className="text-lg font-medium text-gray-700">{message}</p>
        </div>
    );
}

function ErrorState({ error, onRetry }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <div className="w-12 h-12 mb-3 text-red-500">
                <svg
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    className="w-full h-full"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                </svg>
            </div>
            <p className="text-lg font-medium text-gray-900 mb-1">Failed to load data</p>
            <p className="text-sm text-gray-500 mb-4 max-w-md">{error}</p>
            <button
                onClick={onRetry}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
            >
                Try again
            </button>
        </div>
    );
}

/**
 * Main component
 */
export function DataTableShell({
    title = "Data",
    columns = [],
    rows = [],
    total = 0,
    page = 1,
    limit = 50,
    onPageChange,
    onLimitChange,
    loading = false,
    error = null,
    search = "",
    onSearch,
    sort = "createdAt",
    dir = "desc",
    onSort,
    actions, // function(row) => Action[]
    rowKey = "id",
    onRowClick,
    emptyMessage = "No records found",
    emptyIcon,
    toolbarChildren, // extra toolbar buttons
    className = "",
    // RDT options
    noHeader = false,
    highlightOnHover = true,
    density = "comfortable", // "compact" | "comfortable" | "standard"
    responsive = true,
    pagination = true, // if false, hide built-in pagination (we render ours)
    pointerOnHover = true,
    // Custom renderers
    statusColumn, // name of column that should get StatusBadge
    statusDotOnly = false,
    // Advanced
    rowClassName,
}) {
    // Default columns get sort icons
    const enhancedColumns = useMemo(() => {
        return columns.map((col) => {
            if (col.name === statusColumn) {
                return {
                    ...col,
                    sortable: true,
                    cell: (row) => (
                        <StatusBadge
                            status={row[col.name]}
                            showDot={statusDotOnly}
                            dotOnly={statusDotOnly}
                        />
                    ),
                };
            }
            if (col.sortable !== false) {
                return {
                    ...col,
                    sortable: true,
                };
            }
            return col;
        });
    }, [columns, statusColumn, statusDotOnly]);

    // Action column (always last if actions provided)
    const finalColumns = useMemo(() => {
        if (!actions) return enhancedColumns;
        return [
            ...enhancedColumns,
            {
                name: "actions",
                label: "",
                width: 60,
                sortable: false,
                cell: (row) => (
                    <DefaultRowActions
                        row={row}
                        onEdit={actions(row).find((a) => a.label === "Edit")?.onClick}
                        onDelete={actions(row).find((a) => a.label === "Delete")?.onClick}
                    />
                ),
            },
        ];
    }, [enhancedColumns, actions]);

    // Sort handler for RDT
    const handleSortChange = useCallback(
        (sortBy, direction) => {
            if (onSort) onSort(sortBy, direction);
        },
        [onSort]
    );

    // Row click
    const handleRowClick = useCallback(
        (e, row) => {
            if (onRowClick) onRowClick(row);
        },
        [onRowClick]
    );

    if (error) {
        return (
            <div className={className}>
                <ErrorState error={error} onRetry={() => onPageChange?.(1)} />
            </div>
        );
    }

    if (rows.length === 0 && !loading) {
        return (
            <div className={className}>
                <EmptyState message={emptyMessage} icon={emptyIcon} />
            </div>
        );
    }

    return (
        <div className={className}>
            <Toolbar
                title={title}
                search={search}
                onSearch={onSearch}
                limit={limit}
                onLimitChange={onLimitChange}
                loading={loading}
                onRefresh={() => onPageChange?.(page)}
                children={toolbarChildren}
            />

            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <DataTable
                    columns={finalColumns}
                    data={rows}
                    keyField={rowKey}
                    pagination={false} // we render our own
                    selectableRows={false}
                    highlightOnHover={highlightOnHover}
                    density={density}
                    responsive={responsive}
                    pointerOnHover={pointerOnHover}
                    noHeader={noHeader}
                    onSort={handleSortChange}
                    sortBy={sort}
                    sortDirection={dir === "asc" ? "asc" : "desc"}
                    onRowClicked={handleRowClick}
                    customStyles={{
                        header: {
                            style: {
                                backgroundColor: "#f9fafb",
                                borderBottom: "1px solid #e5e7eb",
                                fontWeight: 600,
                                fontSize: "0.75rem",
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#374151",
                            },
                        },
                        rows: {
                            style: {
                                minHeight: "48px",
                            },
                            stripedStyle: {
                                backgroundColor: "#f9fafb",
                            },
                            highlightStyle: {
                                backgroundColor: "#eff6ff",
                            },
                        },
                        cells: {
                            style: {
                                padding: "0.75rem 1rem",
                                fontSize: "0.875rem",
                                color: "#1f2937",
                            },
                        },
                    }}
                />
            </div>

            <Pagination
                page={page}
                totalPages={total === 0 ? 0 : Math.ceil(total / limit)}
                total={total}
                limit={limit}
                onPageChange={onPageChange}
                onLimitChange={onLimitChange}
            />
        </div>
    );
}