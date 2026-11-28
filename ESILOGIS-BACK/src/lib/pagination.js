// src/lib/pagination.js - Shared query-string parsing for paginated lists.

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Parse `?page=&limit=` into values safe to hand to Prisma.
 * Invalid, missing or negative values fall back to page 1 / the default limit,
 * and the limit is always capped so a client cannot request the whole table.
 */
function parsePagination(
    query = {},
    { defaultLimit = DEFAULT_LIMIT, maxLimit = MAX_LIMIT } = {}
) {
    const rawPage = parseInt(query.page, 10);
    const rawLimit = parseInt(query.limit, 10);

    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit =
        Number.isFinite(rawLimit) && rawLimit > 0
            ? Math.min(rawLimit, maxLimit)
            : defaultLimit;

    return { page, limit, skip: (page - 1) * limit };
}

function paginationMeta({ page, limit, total }) {
    return {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
}

module.exports = { parsePagination, paginationMeta, DEFAULT_LIMIT, MAX_LIMIT };
