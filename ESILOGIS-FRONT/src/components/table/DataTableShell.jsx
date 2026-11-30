// src/components/table/DataTableShell.jsx — Wrapper around react-data-table-component.
// Provides: toolbar (search, page size, refresh, filter slots), server-side
// pagination footer, empty/error states, and consistent styling.
//
// Usage:
//   <DataTableShell
//     title="Equipments"
//     columns={columns}
//     rows={rows} total={total} page={page} limit={limit}
//     onPageChange={setPage} onLimitChange={setLimit}
//     loading={loading} error={error}
//     search={search} onSearch={setSearch}
//     sort={sort} dir={dir} onSort={setSort}
//     onRefresh={refetch}
//     toolbarFilters={<select .../>}
//     toolbarActions={<Link .../>}
//   />

import React, { useCallback } from "react";
import DataTable from "react-data-table-component";
import { Search, RefreshCw, Inbox, AlertTriangle } from "lucide-react";
import { RowActions } from "./RowActions";
import { StatusBadge } from "./StatusBadge";

function Toolbar({
    title,
    search,
    onSearch,
    limit,
    onLimitChange,
    loading,
    onRefresh,
    toolbarFilters,
    toolbarActions,
    hideSearch,
}) {
    return (
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
            <div className="flex flex-wrap items-center gap-3">
                {title && (
                    <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
                )}
                {toolbarFilters}
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {!hideSearch && (
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search…"
                            value={search}
                            onChange={(event) => onSearch?.(event.target.value)}
                            className="w-full sm:w-56 pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            aria-label="Search"
                        />
                    </div>
                )}

                {onLimitChange && (
                    <select
                        value={limit}
                        onChange={(event) => onLimitChange(Number(event.target.value))}
                        className="px-2 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        aria-label="Rows per page"
                    >
                        {[10, 20, 50, 100].map((size) => (
                            <option key={size} value={size}>
                                {size} / page
                            </option>
                        ))}
                    </select>
                )}

                {onRefresh && (
                    <button
                        type="button"
                        onClick={onRefresh}
                        disabled={loading}
                        className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                        aria-label="Refresh"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>
                )}

                {toolbarActions}
            </div>
        </div>
    );
}

function PaginationFooter({ page, totalPages, total, limit, onPageChange }) {
    const first = total === 0 ? 0 : (page - 1) * limit + 1;
    const last = Math.min(page * limit, total);

    const pageButtons = [];
    const maxVisible = 5;
    let start = Math.max(1, page - Math.floor(maxVisible / 2));
    const end = Math.min(totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);
    for (let i = start; i <= end; i += 1) pageButtons.push(i);

    const buttonClass =
        "min-w-[34px] px-2 py-1.5 text-sm border border-gray-300 rounded-md bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed";

    return (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-4">
            <p className="text-sm text-gray-600">
                {total === 0
                    ? "No records"
                    : `Showing ${first}–${last} of ${total}`}
            </p>

            {totalPages > 1 && (
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        className={buttonClass}
                        onClick={() => onPageChange(1)}
                        disabled={page === 1}
                        aria-label="First page"
                    >
                        ««
                    </button>
                    <button
                        type="button"
                        className={buttonClass}
                        onClick={() => onPageChange(page - 1)}
                        disabled={page === 1}
                        aria-label="Previous page"
                    >
                        «
                    </button>

                    {pageButtons.map((number) => (
                        <button
                            key={number}
                            type="button"
                            onClick={() => onPageChange(number)}
                            className={`${buttonClass} ${
                                number === page
                                    ? "!bg-blue-600 !border-blue-600 !text-white"
                                    : ""
                            }`}
                            aria-current={number === page ? "page" : undefined}
                        >
                            {number}
                        </button>
                    ))}

                    <button
                        type="button"
                        className={buttonClass}
                        onClick={() => onPageChange(page + 1)}
                        disabled={page === totalPages}
                        aria-label="Next page"
                    >
                        »
                    </button>
                    <button
                        type="button"
                        className={buttonClass}
                        onClick={() => onPageChange(totalPages)}
                        disabled={page === totalPages}
                        aria-label="Last page"
                    >
                        »»
                    </button>
                </div>
            )}
        </div>
    );
}

function EmptyState({ message, icon: Icon = Inbox }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <Icon className="w-12 h-12 mb-3 text-gray-300" />
            <p className="text-base font-medium text-gray-700">{message}</p>
        </div>
    );
}

function ErrorState({ error, onRetry }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <AlertTriangle className="w-12 h-12 mb-3 text-red-400" />
            <p className="text-base font-medium text-gray-900 mb-1">
                Could not load data
            </p>
            <p className="text-sm text-gray-500 mb-4 max-w-md">{error}</p>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                    Try again
                </button>
            )}
        </div>
    );
}

const CUSTOM_STYLES = {
    table: { style: { backgroundColor: "transparent" } },
    header: {
        style: {
            backgroundColor: "#f9fafb",
            borderBottom: "1px solid #e5e7eb",
            fontWeight: 600,
            fontSize: "0.75rem",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "#374151",
            minHeight: "44px",
        },
    },
    headCells: {
        style: { paddingLeft: "1rem", paddingRight: "1rem" },
    },
    rows: {
        style: { minHeight: "48px" },
        highlightOnHoverStyle: { backgroundColor: "#eff6ff" },
    },
    cells: {
        style: {
            paddingLeft: "1rem",
            paddingRight: "1rem",
            fontSize: "0.875rem",
            color: "#1f2937",
        },
    },
    pagination: { style: { display: "none" } },
};

export function DataTableShell({
    title,
    columns = [],
    rows = [],
    total = 0,
    page = 1,
    limit = 50,
    onPageChange = () => {},
    onLimitChange,
    loading = false,
    error = null,
    search = "",
    onSearch,
    sort,
    dir = "desc",
    onSort,
    onRefresh,
    actions,               // optional: (row) => Action[]
    rowKey = "id",
    onRowClick,
    emptyMessage = "No records found",
    emptyIcon,
    toolbarFilters,
    toolbarActions,
    hideSearch = false,
    hideToolbar = false,
    showPagination = true,
    density = "comfortable",
    highlightOnHover = true,
    pointerOnHover = true,
    className = "",
    statusField,
    statusDotOnly = false,
}) {
    const handleSort = useCallback(
        (column, direction) => {
            const field = column?.sortField ?? column?.id ?? column?.name;
            if (field && onSort) onSort(field, direction);
        },
        [onSort]
    );

    const finalColumns = React.useMemo(() => {
        const mapped = columns.map((column) => {
            if (statusField && column.id === statusField) {
                return {
                    ...column,
                    cell: (row) => (
                        <StatusBadge
                            status={row[statusField]}
                            dotOnly={statusDotOnly}
                        />
                    ),
                };
            }
            return column;
        });

        if (!actions) return mapped;

        return [
            ...mapped,
            {
                id: "__actions",
                name: "",
                width: "56px",
                sortable: false,
                cell: (row) => (
                    <RowActions actions={actions(row) ?? []} row={row} />
                ),
            },
        ];
    }, [columns, actions, statusField, statusDotOnly]);

    const content = error ? (
        <ErrorState error={error} onRetry={onRefresh} />
    ) : !loading && rows.length === 0 ? (
        <EmptyState message={emptyMessage} icon={emptyIcon} />
    ) : (
        <DataTable
            columns={finalColumns}
            data={rows}
            keyField={rowKey}
            pagination={false}
            selectableRows={false}
            highlightOnHover={highlightOnHover}
            pointerOnHover={pointerOnHover}
            responsive
            density={density}
            progressPending={loading}
            sortServer
            onSort={handleSort}
            sortBy={sort}
            sortDirection={dir === "asc" ? "asc" : "desc"}
            onRowClicked={onRowClick}
            customStyles={CUSTOM_STYLES}
            noDataComponent={<div className="py-8 text-gray-500">{emptyMessage}</div>}
        />
    );

    return (
        <div className={className}>
            {!hideToolbar && (
                <Toolbar
                    title={title}
                    search={search}
                    onSearch={onSearch}
                    limit={limit}
                    onLimitChange={onLimitChange}
                    loading={loading}
                    onRefresh={onRefresh}
                    toolbarFilters={toolbarFilters}
                    toolbarActions={toolbarActions}
                    hideSearch={hideSearch || !onSearch}
                />
            )}

            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                {content}
            </div>

            {showPagination && (
                <PaginationFooter
                    page={page}
                    totalPages={total === 0 ? 0 : Math.ceil(total / limit)}
                    total={total}
                    limit={limit}
                    onPageChange={onPageChange}
                />
            )}
        </div>
    );
}

export default DataTableShell;