// src/features/search/opensearch.client.js
//
// Single shared OpenSearch client. In Docker the backend reaches the search
// container at http://opensearch:9200; outside Docker it defaults to
// http://localhost:9200.
const { Client } = require("@opensearch-project/opensearch");
const logger = require("../../utils/logger");

const node = process.env.OPENSEARCH_NODE || "http://localhost:9200";
const username = process.env.OPENSEARCH_USERNAME || "";
const password = process.env.OPENSEARCH_PASSWORD || "";

const client = new Client({
    node,
    auth: username ? { username, password } : undefined,
    requestTimeout: Number(process.env.OPENSEARCH_TIMEOUT_MS || 10000),
    maxRetries: Number(process.env.OPENSEARCH_MAX_RETRIES || 2),
    sniffOnStart: false,
});

// The OpenSearch JS client returns either the body directly or a wrapper,
// depending on the API/version. Normalise both so the rest of the code is
// simple.
function bodyOf(response) {
    // Search responses carry `hits`; count responses carry `count`. The v2
    // client wraps the payload in `.body`, so prefer that whenever it is an
    // object. Boolean responses (e.g. indices.exists) keep their raw shape.
    if (response && typeof response.body === "object" && response.body !== null) {
        return response.body;
    }
    return response;
}

let availability = { checkedAt: 0, available: null };

async function isAvailable({ force = false } = {}) {
    const now = Date.now();
    if (!force && availability.available !== null && now - availability.checkedAt < 5000) {
        return availability.available;
    }

    try {
        await client.cluster.health({ timeout: "2s" });
        availability = { checkedAt: now, available: true };
        return true;
    } catch (error) {
        availability = { checkedAt: now, available: false };
        logger.warn(`OpenSearch is not reachable at ${node}: ${error.message}`);
        return false;
    }
}

module.exports = {
    client,
    bodyOf,
    isAvailable,
    node,
};
