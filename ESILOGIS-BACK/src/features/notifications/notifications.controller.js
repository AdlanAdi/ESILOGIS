// src/features/notifications/notifications.controller.js
const prisma = require("../../lib/prisma");
const logger = require("../../utils/logger");
const { parsePagination, paginationMeta } = require("../../lib/pagination");

// GET /api/notifications?page=&limit=&unread=true
// A user only ever sees their own notifications; ownership is enforced by the
// `userId` filter, never by trusting a client-supplied id.
async function getMyNotifications(req, res) {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res
                .status(401)
                .json({ success: false, message: "Unauthorized" });
        }

        const { page, limit, skip } = parsePagination(req.query);

        const where = { userId };
        if (req.query.unread === "true") {
            where.read = false;
        }

        // Three independent counts/queries in parallel: one round trip of
        // latency instead of three sequential ones.
        const [rows, total, unread] = await Promise.all([
            prisma.notification.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
                select: {
                    id: true,
                    message: true,
                    read: true,
                    createdAt: true,
                },
            }),
            prisma.notification.count({ where }),
            prisma.notification.count({ where: { userId, read: false } }),
        ]);

        return res.status(200).json({
            success: true,
            data: rows,
            pagination: paginationMeta({ page, limit, total }),
            unread,
        });
    } catch (error) {
        logger.error(`Error fetching notifications: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Failed to retrieve notifications",
        });
    }
}

// GET /api/notifications/unread-count
async function getUnreadCount(req, res) {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res
                .status(401)
                .json({ success: false, message: "Unauthorized" });
        }

        const unread = await prisma.notification.count({
            where: { userId, read: false },
        });

        return res.status(200).json({ success: true, unread });
    } catch (error) {
        logger.error(`Error counting notifications: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Failed to count notifications",
        });
    }
}

// PATCH /api/notifications/:id/read
async function markAsRead(req, res) {
    try {
        const userId = req.user?.id;
        const id = parseInt(req.params.id, 10);

        if (!userId) {
            return res
                .status(401)
                .json({ success: false, message: "Unauthorized" });
        }
        if (Number.isNaN(id)) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid notification id" });
        }

        // updateMany + userId: cannot mark someone else's notification as read,
        // and a missing row is reported as 404 instead of leaking existence.
        const result = await prisma.notification.updateMany({
            where: { id, userId },
            data: { read: true },
        });

        if (result.count === 0) {
            return res
                .status(404)
                .json({ success: false, message: "Notification not found" });
        }

        return res
            .status(200)
            .json({ success: true, message: "Notification marked as read" });
    } catch (error) {
        logger.error(`Error marking notification as read: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Failed to update notification",
        });
    }
}

// PATCH /api/notifications/read-all
async function markAllAsRead(req, res) {
    try {
        const userId = req.user?.id;
        if (!userId) {
            return res
                .status(401)
                .json({ success: false, message: "Unauthorized" });
        }

        const result = await prisma.notification.updateMany({
            where: { userId, read: false },
            data: { read: true },
        });

        return res.status(200).json({
            success: true,
            updated: result.count,
            message: `${result.count} notification(s) marked as read`,
        });
    } catch (error) {
        logger.error(`Error marking all notifications as read: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Failed to update notifications",
        });
    }
}

module.exports = {
    getMyNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
};
