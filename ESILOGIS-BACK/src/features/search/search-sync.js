// src/features/search/search-sync.js
//
// Debounced index refresh. A write only marks an entity type as dirty; the
// actual reindex runs once the burst of writes settles. At this data size a
// full type reindex is a single bulk request, so this is simpler and more
// reliable than tracking every individual document mutation (including the
// ones that happen inside Prisma transactions, which client middleware
// cannot see).
const logger = require("../../utils/logger");

const DEBOUNCE_MS = Number(process.env.OPENSEARCH_SYNC_DEBOUNCE_MS || 1200);
const timers = new Map();

function markDirty(type) {
    if (!type) return;

    const pending = timers.get(type);
    if (pending) clearTimeout(pending);

    const timer = setTimeout(async () => {
        timers.delete(type);
        try {
            const { isAvailable } = require("./opensearch.client");
            if (!(await isAvailable())) return;

            const { reindexType } = require("./search.service");
            const count = await reindexType(type);
            logger.info(`OpenSearch: synced "${type}" (${count} documents)`);
        } catch (error) {
            logger.warn(`OpenSearch: sync for "${type}" failed: ${error.message}`);
        }
    }, DEBOUNCE_MS);

    // Do not keep the process alive just for a pending search sync.
    if (typeof timer.unref === "function") timer.unref();

    timers.set(type, timer);
}

module.exports = { markDirty, DEBOUNCE_MS };
