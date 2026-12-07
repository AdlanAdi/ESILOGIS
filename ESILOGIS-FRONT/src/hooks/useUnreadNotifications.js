"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const POLL_MS = 30000;

/**
 * Unread-notification count for the signed-in user.
 *
 * Polls only while the tab is visible, refreshes when the tab regains focus,
 * and listens for the `notifications:changed` event the notifications table
 * fires after marking rows as read, so the badge updates immediately.
 */
export function useUnreadNotifications() {
    const [unread, setUnread] = useState(0);

    useEffect(() => {
        let active = true;

        async function load() {
            try {
                const result = await api.get("/api/notifications/unread-count");
                if (active) setUnread(Math.max(0, Number(result?.unread) || 0));
            } catch {
                // Not signed in yet or backend unreachable: keep the last value.
            }
        }

        function handleVisibility() {
            if (document.visibilityState === "visible") load();
        }

        load();
        const timer = setInterval(() => {
            if (document.visibilityState === "visible") load();
        }, POLL_MS);

        window.addEventListener("focus", load);
        window.addEventListener("notifications:changed", load);
        document.addEventListener("visibilitychange", handleVisibility);

        return () => {
            active = false;
            clearInterval(timer);
            window.removeEventListener("focus", load);
            window.removeEventListener("notifications:changed", load);
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, []);

    return unread;
}
