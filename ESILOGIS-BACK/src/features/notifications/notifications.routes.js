// src/features/notifications/notifications.routes.js
const express = require("express");
const router = express.Router();
const notificationsController = require("./notifications.controller");
const { authenticate } = require("../../middleware/auth.middleware");

/**
 * @swagger
 * tags:
 *   name: Notifications
 *   description: Per-user notifications
 */

/**
 * @swagger
 * /api/notifications:
 *   get:
 *     summary: List the current user's notifications
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20, maximum: 100 }
 *       - in: query
 *         name: unread
 *         schema: { type: boolean }
 *     responses:
 *       200:
 *         description: Paginated notifications plus the unread count
 */
router.get("/", authenticate, notificationsController.getMyNotifications);

/**
 * @swagger
 * /api/notifications/unread-count:
 *   get:
 *     summary: Count unread notifications for the current user
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 */
router.get(
    "/unread-count",
    authenticate,
    notificationsController.getUnreadCount
);

/**
 * @swagger
 * /api/notifications/read-all:
 *   patch:
 *     summary: Mark every notification of the current user as read
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 */
router.patch("/read-all", authenticate, notificationsController.markAllAsRead);

/**
 * @swagger
 * /api/notifications/{id}/read:
 *   patch:
 *     summary: Mark one notification as read
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 */
router.patch("/:id/read", authenticate, notificationsController.markAsRead);

module.exports = router;
