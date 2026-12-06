// src/features/search/search-query.js
//
// Small bridge used by the list services: turn a search term into the set of
// matching entity ids using OpenSearch, and fall back to the caller's local
// Prisma filter when OpenSearch is unavailable. Keeping the fallback means a
// stopped search container degrades search quality instead of breaking the
// page.
const logger = require("../../utils/logger");
const { isAvailable } = require("./opensearch.client");

async function resolveSearchIds(type, term, { limit } = {}) {
    const query = typeof term === "string" ? term.trim() : "";
    if (!query) return null;

    try {
        if (!(await isAvailable())) return null;
        const { searchIds } = require("./search.service");
        return await searchIds(type, query, limit ? { size: limit } : undefined);
    } catch (error) {
        logger.warn(
            `OpenSearch lookup for "${type}" failed, using database fallback: ${error.message}`
        );
        return null;
    }
}

module.exports = { resolveSearchIds };
