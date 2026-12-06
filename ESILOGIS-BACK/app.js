// app.js - Express configuration and middleware setup
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const compression = require("compression");
const passport = require("passport");
const swaggerUi = require("swagger-ui-express");
const logger = require("./src/utils/logger");
require("dotenv").config();
const client = require("twilio")(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const swaggerSpec = require("./src/config/swagger");
const { globalLimiter } = require("./src/middleware/rate-limit.middleware");
require("./src/config/passport");

// Import routes
const appRoutes = require("./src/app.routes");
const searchSyncMiddleware = require("./src/features/search/search-sync.middleware");

// Initialize express app
const app = express();

// Trust a configurable number of proxy hops so rate limiting keys on the real
// client IP. Keep the default at 0 for direct connections, where trusting
// X-Forwarded-For would let clients spoof their address.
app.set("trust proxy", Number(process.env.TRUST_PROXY || 0));

// Security and optimization middleware
app.use(helmet());

// Allow one or more explicit frontend origins. A missing Origin header
// (server-to-server, curl) is allowed; unknown browser origins get no CORS
// headers.
const allowedOrigins = (
    process.env.CORS_ORIGINS ||
    process.env.FRONTEND_URL ||
    "http://localhost:3000"
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(null, false);
        },
        credentials: true,
    })
);
app.use(compression());

// Throttle API and auth traffic before parsing bodies.
app.use("/api", globalLimiter);
app.use("/auth", globalLimiter);

// Request parsing
app.use(express.json({ limit: "1mb" }));
app.use(
    express.urlencoded({ extended: true, limit: "1mb", parameterLimit: 100 })
);

app.use(passport.initialize());

// Search index sync middleware (after auth so req.user is available if needed)
app.use(searchSyncMiddleware);

// API Documentation
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Health check endpoint
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        uptime: process.uptime(),
        timestamp: Date.now(),
    });
});

// Mount all routes
app.use("/", appRoutes);

// Root route
app.get("/", (req, res) => {
    res.send(
        'API is running... Check out <a href="/api-docs">API Documentation</a>'
    );
});

// async function sendSMS(to, body){
//     try {
//         const message = await client.messages.create({
//             body,
//             from: process.env.TWILIO_PHONE_NUMBER,
//             to,
//         });
//         return message;
//     } catch (error) {
//         logger.error("Error sending SMS:", error);
//         throw new Error("Error sending SMS");
//     }
// }

// sendSMS("+213540026451", "Salam mn 3nd VANGUARD");

// Unknown routes get a JSON response instead of Express' HTML page.
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    if (err.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request body too large",
        });
    }

    if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON body",
        });
    }

    logger.error(err.stack);
    res.status(500).json({
        error: "Server error",
        message:
            process.env.NODE_ENV === "development"
                ? err.message
                : "An unexpected error occurred",
    });
});

module.exports = app;
