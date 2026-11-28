// src/components/table/RowActions.jsx — Reusable action menu (portal dropdown).
// Replaces the 2–5 copies of createPortal dropdown code in every table.

import React, { useRef, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical, X } from "lucide-react";

const DROPDOWN_WIDTH = 160; // px

/**
 * <RowActions
 *   actions={[
 *     { label: "Edit", onClick: (row) => ..., icon: Edit },
 *     { label: "Delete", onClick: (row) => ..., danger: true, confirm: "Sure?" },
 *   ]}
 *   row={row}
 *   trigger={<MoreVertical className="w-5 h-5 text-gray-400 hover:text-gray-600" />}
 * />
 */
export function RowActions({ actions = [], row, trigger, align = "right" }) {
    const [open, setOpen] = useState(false);
    const buttonRef = useRef(null);
    const menuRef = useRef(null);

    // Close on outside click / Escape
    useEffect(() => {
        function handleClick(e) {
            if (
                buttonRef.current?.contains(e.target) ||
                menuRef.current?.contains(e.target)
            )
                return;
            setOpen(false);
        }
        function handleKey(e) {
            if (e.key === "Escape") setOpen(false);
        }
        if (open) {
            document.addEventListener("mousedown", handleClick);
            document.addEventListener("keydown", handleKey);
        }
        return () => {
            document.removeEventListener("mousedown", handleClick);
            document.removeEventListener("keydown", handleKey);
        };
    }, [open]);

    const menuContent = (
        <div
            ref={menuRef}
            className={`fixed z-50 min-w-[${DROPDOWN_WIDTH}px] bg-white rounded-md shadow-lg border border-gray-200 py-1`}
            role="menu"
            style={{
                top: open ? buttonRef.current?.getBoundingClientRect().bottom : -9999,
                left:
                    align === "right"
                        ? buttonRef.current?.getBoundingClientRect().right -
                          DROPDOWN_WIDTH
                        : buttonRef.current?.getBoundingClientRect().left,
            }}
        >
            {actions.map((action, i) => (
                <button
                    key={i}
                    role="menuitem"
                    tabIndex={-1}
                    onClick={() => {
                        if (action.confirm && !window.confirm(action.confirm)) return;
                        action.onClick(row);
                        setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 ${
                        action.danger
                            ? "text-red-600 hover:bg-red-50"
                            : "text-gray-700 hover:bg-gray-50"
                    }`}
                >
                    {action.icon && <action.icon className="w-4 h-4" />}
                    {action.label}
                </button>
            ))}
        </div>
    );

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="p-1 rounded hover:bg-gray-100 transition-colors"
                aria-expanded={open}
                aria-haspopup="true"
            >
                {trigger ?? (
                    <MoreVertical className="w-5 h-5 text-gray-400 hover:text-gray-600" />
                )}
            </button>
            {open && createPortal(menuContent, document.body)}
        </>
    );
}

/**
 * Convenience wrapper for the common "Edit | Delete" pattern.
 * <DefaultRowActions
 *   row={row}
 *   onEdit={(row) => ...}
 *   onDelete={(row) => ...}
 *   canEdit={true}
 *   canDelete={true}
 * />
 */
export function DefaultRowActions({
    row,
    onEdit,
    onDelete,
    canEdit = true,
    canDelete = true,
    editLabel = "Edit",
    deleteLabel = "Delete",
    trigger,
}) {
    const actions = React.useMemo(() => {
        const a = [];
        if (canEdit && onEdit) a.push({ label: editLabel, onClick: onEdit });
        if (canDelete && onDelete)
            a.push({
                label: deleteLabel,
                onClick: onDelete,
                danger: true,
                confirm: `Delete this item?`,
            });
        return a;
    }, [onEdit, onDelete, canEdit, canDelete, editLabel, deleteLabel]);

    return <RowActions actions={actions} row={row} trigger={trigger} />;
}