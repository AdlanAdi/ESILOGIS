// src/middleware/rate-limit.middleware.js - Request throttling
//
// Limits are deliberately generous for normal browsing (the dashboard and
// tables issue several requests per page) but tight enough to stop credential
// stuffing and upload abuse.

const rateLimit = require("express-rate-limit");

function jsonLimiter({ windowMs, limit, message, skipSuccessfulRequests = false }) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: true,
        legacyHeaders: false,
        skipSuccessfulRequests,
        handler: (req, res) => {
            res.status(429).json({
                success: false,
                message,
            });
        },
    });
}

// All API and auth traffic, keyed by client IP.
const globalLimiter = jsonLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    message: "Too many requests from this IP. Please try again later.",
});

// Successful logins do not count, so normal re-logins are unaffected while
// repeated failures are throttled.
const loginLimiter = jsonLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    message: "Too many login attempts. Please try again in 15 minutes.",
});

// Registration, password reset requests and reset submissions.
const authLimiter = jsonLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: "Too many authentication requests. Please try again later.",
});

const uploadLimiter = jsonLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    message: "Too many uploads. Please try again later.",
});

module.exports = {
    globalLimiter,
    loginLimiter,
    authLimiter,
    uploadLimiter,
};
