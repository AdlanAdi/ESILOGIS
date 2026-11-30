// src/components/table/RowActions.jsx — Reusable action menu (portal dropdown).
// Replaces the 2–5 copies of createPortal dropdown code in every table.

import React, { useRef, useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";

const MENU_WIDTH = 176;

/**
 * <RowActions
 *   actions={[
 *     { label: "Edit", onClick: (row) => ..., icon: Edit },
 *     { label: "Delete", onClick: (row) => ..., danger: true, confirm: "Delete?" },
 *   ]}
 *   row={row}
 * />
 */
export function RowActions({ actions = [], row, trigger, align = "right" }) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });
    const buttonRef = useRef(null);
    const menuRef = useRef(null);

    const placeMenu = useCallback(() => {
        const rect = buttonRef.current?.getBoundingClientRect();
        if (!rect) return;

        const left =
            align === "right"
                ? Math.max(8, rect.right - MENU_WIDTH)
                : Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8);

        // Flip above the button when there is not enough room below.
        const menuHeight = (actions.length || 1) * 40 + 8;
        const openUp = rect.bottom + menuHeight > window.innerHeight;

        setPosition({
            top: openUp ? Math.max(8, rect.top - menuHeight) : rect.bottom + 4,
            left,
        });
    }, [align, actions.length]);

    const openMenu = useCallback(() => {
        placeMenu();
        setOpen(true);
    }, [placeMenu]);

    useEffect(() => {
        if (!open) return;

        function handleClick(event) {
            if (
                buttonRef.current?.contains(event.target) ||
                menuRef.current?.contains(event.target)
            ) {
                return;
            }
            setOpen(false);
        }
        function handleKey(event) {
            if (event.key === "Escape") setOpen(false);
        }
        function handleReposition() {
            setOpen(false);
        }

        document.addEventListener("mousedown", handleClick);
        document.addEventListener("keydown", handleKey);
        window.addEventListener("resize", handleReposition);
        window.addEventListener("scroll", handleReposition, true);

        return () => {
            document.removeEventListener("mousedown", handleClick);
            document.removeEventListener("keydown", handleKey);
            window.removeEventListener("resize", handleReposition);
            window.removeEventListener("scroll", handleReposition, true);
        };
    }, [open]);

    if (!actions.length) return null;

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => (open ? setOpen(false) : openMenu())}
                className="p-1.5 rounded-md hover:bg-gray-100 transition-colors"
                aria-expanded={open}
                aria-haspopup="menu"
                aria-label="Row actions"
            >
                {trigger ?? (
                    <MoreVertical className="w-5 h-5 text-gray-500" />
                )}
            </button>

            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="menu"
                        style={{
                            position: "fixed",
                            top: position.top,
                            left: position.left,
                            width: MENU_WIDTH,
                        }}
                        className="z-[1000] bg-white rounded-lg shadow-xl border border-gray-200 py-1"
                    >
                        {actions.map((action, index) => (
                            <button
                                key={`${action.label}-${index}`}
                                role="menuitem"
                                tabIndex={-1}
                                disabled={action.disabled}
                                onClick={() => {
                                    if (
                                        action.confirm &&
                                        !window.confirm(action.confirm)
                                    ) {
                                        return;
                                    }
                                    setOpen(false);
                                    action.onClick?.(row);
                                }}
                                className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                    action.danger
                                        ? "text-red-600 hover:bg-red-50"
                                        : "text-gray-700 hover:bg-gray-50"
                                }`}
                            >
                                {action.icon && (
                                    <action.icon className="w-4 h-4 shrink-0" />
                                )}
                                <span className="truncate">{action.label}</span>
                            </button>
                        ))}
                    </div>,
                    document.body
                )}
        </>
    );
}

/**
 * Convenience wrapper for the common "Edit | Delete" pattern.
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
    const actions = [];
    if (canEdit && onEdit) actions.push({ label: editLabel, onClick: onEdit });
    if (canDelete && onDelete) {
        actions.push({
            label: deleteLabel,
            onClick: onDelete,
            danger: true,
            confirm: "Delete this item?",
        });
    }

    return <RowActions actions={actions} row={row} trigger={trigger} />;
}