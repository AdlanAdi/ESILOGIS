const express = require("express");
const { Role } = require("@prisma/client");
const searchController = require("./search.controller");
const {
    authenticate,
    restrictTo,
} = require("../../middleware/auth.middleware");

const searchRouter = express.Router();

/**
 * @swagger
 * /api/search:
 *   get:
 *     summary: Search across indexed entities
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         required: true
 *       - in: query
 *         name: types
 *         schema:
 *           type: string
 *         description: Comma-separated subset of indexed entity types
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Hits per entity type (1-20, default 5)
 *     responses:
 *       200:
 *         description: Ranked hits grouped by entity type
 *       503:
 *         description: Search service unavailable
 */
searchRouter.get("/", authenticate, searchController.search);

/**
 * @swagger
 * /api/search/status:
 *   get:
 *     summary: Report OpenSearch availability and document counts
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 */
searchRouter.get(
    "/status",
    authenticate,
    restrictTo(Role.ADMIN),
    searchController.status
);

/**
 * @swagger
 * /api/search/reindex:
 *   post:
 *     summary: Rebuild one or all search indices from the database
 *     tags: [Search]
 *     security:
 *       - bearerAuth: []
 */
searchRouter.post(
    "/reindex",
    authenticate,
    restrictTo(Role.ADMIN),
    searchController.reindex
);

module.exports = searchRouter;
