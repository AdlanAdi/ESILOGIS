// src/features/search/search-sync.middleware.js
//
// Maps a successful write request to the search index that must be refreshed.
// This keeps index updates out of every service and also covers mutations that
// run inside Prisma transactions.
const { markDirty } = require("./search-sync");

// Order matters: "/api/equipment-type" must be tested before "/api/equipment".
const ROUTE_TYPES = [
    ["/api/equipment-type", "equipmentType"],
    ["/api/equipment", "equipment"],
    ["/api/intervention", "intervention"],
    ["/api/technicians", "person"],
    ["/api/userAccounts", "user"],
    ["/api/location", "location"],
    ["/api/departments", "department"],
    ["/api/files", "document"],
    ["/auth", "user"],
];

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Login and password flows are POSTs but do not change any indexed user field,
// so they should not schedule a reindex.
const SKIP_PREFIXES = [
    "/auth/login",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/google",
];

function searchSyncMiddleware(req, res, next) {
    if (!WRITE_METHODS.has(req.method)) return next();

    const url = req.originalUrl || req.url || "";
    // The search endpoints manage the indices themselves.
    if (url.startsWith("/api/search")) return next();
    if (SKIP_PREFIXES.some((prefix) => url.startsWith(prefix))) return next();

    const match = ROUTE_TYPES.find(([prefix]) => url.startsWith(prefix));
    if (!match) return next();

    res.on("finish", () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
            markDirty(match[1]);
        }
    });

    next();
}

module.exports = searchSyncMiddleware;
