const searchService = require("./search.service");
const logger = require("../../utils/logger");
const { SEARCHABLE_TYPES } = require("./index-definitions");
const { isAvailable } = require("./opensearch.client");

function clamp(value, min, max) {
    const number = Number.parseInt(value, 10);
    if (!Number.isFinite(number)) return min;
    return Math.min(Math.max(number, min), max);
}

function parseTypes(value) {
    if (typeof value !== "string" || !value.trim()) return undefined;
    return value
        .split(",")
        .map((type) => type.trim())
        .filter((type) => SEARCHABLE_TYPES.includes(type));
}

// GET /api/search?q=&types=&limit=
async function search(req, res) {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

    if (!query) {
        return res.status(200).json({ success: true, query: "", data: [] });
    }
    if (query.length > 200) {
        return res.status(400).json({
            success: false,
            message: "Search query is too long (maximum 200 characters)",
        });
    }

    try {
        if (!(await isAvailable())) {
            return res.status(503).json({
                success: false,
                message: "Search service is unavailable",
            });
        }

        const types = parseTypes(req.query.types);
        const limit = clamp(req.query.limit ?? 5, 1, 20);

        const data = await searchService.searchAll(query, { types, limit });

        return res.status(200).json({
            success: true,
            query,
            data: data.filter((group) => group.total > 0),
        });
    } catch (error) {
        logger.error(`Search failed for "${query}": ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Search failed",
        });
    }
}

// GET /api/search/status
async function status(req, res) {
    try {
        const result = await searchService.getStatus();
        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        logger.error(`Search status failed: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Failed to read search status",
        });
    }
}

// POST /api/search/reindex  (optionally { types: ["intervention"] })
async function reindex(req, res) {
    try {
        if (!(await isAvailable())) {
            return res.status(503).json({
                success: false,
                message: "Search service is unavailable",
            });
        }

        const requested = Array.isArray(req.body?.types)
            ? req.body.types.filter((type) => SEARCHABLE_TYPES.includes(type))
            : [];

        if (requested.length > 0) {
            const indexed = {};
            for (const type of requested) {
                indexed[type] = await searchService.reindexType(type);
            }
            return res.status(200).json({ success: true, indexed });
        }

        const result = await searchService.reindexAll();
        return res.status(200).json({ success: true, ...result });
    } catch (error) {
        logger.error(`Search reindex failed: ${error.message}`);
        return res.status(500).json({
            success: false,
            message: "Reindex failed",
        });
    }
}

module.exports = { search, status, reindex };
