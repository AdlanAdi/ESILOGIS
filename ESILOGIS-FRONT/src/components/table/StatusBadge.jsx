// src/components/table/StatusBadge.jsx — Centralized status → color/label mapping.
// Import once, use everywhere. No more duplicated color maps in every table.

import React from "react";

/**
 * Tailwind badge classes per status value.
 * Add new statuses here; every table using StatusBadge picks them up automatically.
 */
const STATUS_STYLES = {
    // InterventionStatus
    PENDING: { bg: "bg-yellow-100", text: "text-yellow-800", label: "Pending" },
    IN_PROGRESS: { bg: "bg-blue-100", text: "text-blue-800", label: "In Progress" },
    COMPLETED: { bg: "bg-green-100", text: "text-green-800", label: "Completed" },
    APPROVED: { bg: "bg-purple-100", text: "text-purple-800", label: "Approved" },
    CANCELLED: { bg: "bg-red-100", text: "text-red-800", label: "Cancelled" },
    DENIED: { bg: "bg-orange-100", text: "text-orange-800", label: "Denied" },
    PAUSED: { bg: "bg-gray-100", text: "text-gray-800", label: "Paused" },

    // EquipmentStatus
    IN_SERVICE: { bg: "bg-green-100", text: "text-green-800", label: "In Service" },
    OUT_OF_SERVICE: { bg: "bg-red-100", text: "text-red-800", label: "Out of Service" },
    UNDER_MAINTENANCE: { bg: "bg-yellow-100", text: "text-yellow-800", label: "Under Maintenance" },
    RETIRED: { bg: "bg-gray-100", text: "text-gray-800", label: "Retired" },

    // Notification / generic
    READ: { bg: "bg-gray-100", text: "text-gray-700", label: "Read" },
    UNREAD: { bg: "bg-blue-100", text: "text-blue-800", label: "Unread" },
    NEW: { bg: "bg-blue-100", text: "text-blue-800", label: "New" },

    // Fallback
    DEFAULT: { bg: "bg-slate-100", text: "text-slate-700", label: "" },
};

function getStyle(status) {
    if (!status) return STATUS_STYLES.DEFAULT;
    const key = String(status).toUpperCase();
    return STATUS_STYLES[key] ?? STATUS_STYLES.DEFAULT;
}

/**
 * <StatusBadge status={row.status} />
 * <StatusBadge status={row.status} showDot={true} />
 * <StatusBadge status={row.status} customLabel="My Label" />
 */
export function StatusBadge({
    status,
    showDot = false,
    customLabel,
    className = "",
    dotOnly = false,
}) {
    const { bg, text, label } = getStyle(status);
    const displayLabel = customLabel ?? label ?? String(status ?? "—");

    if (dotOnly) {
        return (
            <span
                className={`inline-block w-2.5 h-2.5 rounded-full ${bg} ${className}`}
                title={displayLabel}
                aria-label={displayLabel}
            />
        );
    }

    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${bg} ${text} ${className}`}
        >
            {showDot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />}
            {displayLabel}
        </span>
    );
}

/**
 * Convenience: render a dot + label for table cells where space is tight.
 * <StatusDot status={row.status} />
 */
export function StatusDot({ status, className = "", title }) {
    const { bg, label } = getStyle(status);
    return (
        <span
            className={`inline-flex items-center gap-1.5 ${className}`}
            title={title ?? label}
        >
            <span className={`w-2.5 h-2.5 rounded-full ${bg}`} />
            <span className="text-xs font-medium text-gray-700">{label}</span>
        </span>
    );
}