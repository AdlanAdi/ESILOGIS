// src/features/search/search.service.js
//
// Owns the OpenSearch indices: mappings, document building, reindexing and
// querying. PostgreSQL remains the source of truth; OpenSearch is a derived
// read model that is rebuilt from Prisma.
const prisma = require("../../lib/prisma");
const logger = require("../../utils/logger");
const { client, bodyOf, isAvailable, node } = require("./opensearch.client");
const {
    INDEX_DEFINITIONS,
    SEARCHABLE_TYPES,
    indexFor,
} = require("./index-definitions");

const MAX_HITS = Number(process.env.SEARCH_MAX_HITS || 2000);
const ensured = new Set();
const inFlight = new Map();

// ---- Index management ---------------------------------------------------

async function ensureIndex(type) {
    if (ensured.has(type)) return;

    const definition = indexFor(type);
    let exists = false;

    try {
        const response = await client.indices.exists({ index: definition.index });
        exists = response === true || response?.body === true;
    } catch (error) {
        const status = error.statusCode || error.meta?.statusCode;
        if (status !== 404) throw error;
    }

    if (!exists) {
        try {
            await client.indices.create({
                index: definition.index,
                body: {
                    settings: {
                        number_of_shards: 1,
                        number_of_replicas: 0,
                    },
                    mappings: {
                        properties: definition.properties,
                    },
                },
            });
            logger.info(`Created OpenSearch index ${definition.index}`);
        } catch (error) {
            // Another process may have created it between exists() and create().
            if (!/resource_already_exists_exception/.test(error.message || "")) {
                throw error;
            }
        }
    }

    ensured.add(type);
}

async function ensureIndices() {
    for (const type of SEARCHABLE_TYPES) {
        await ensureIndex(type);
    }
}

// ---- Document builders --------------------------------------------------
// Each builder returns plain objects. No password hashes ever go in here.

async function buildInterventionDocuments() {
    const rows = await prisma.intervention.findMany({
        include: {
            location: true,
            equipment: true,
            reportedBy: {
                select: { email: true, firstName: true, lastName: true },
            },
            assignees: {
                include: {
                    person: {
                        select: {
                            firstName: true,
                            lastName: true,
                            email: true,
                        },
                    },
                },
            },
        },
    });

    return rows.map((row) => ({
        id: row.id,
        description: row.description || "",
        status: row.status,
        priority: row.priority,
        type: row.type,
        locationName: row.location?.name || "",
        equipmentInventoryCode: row.equipment?.inventoryCode || "",
        reportedByEmail: row.reportedBy?.email || "",
        reportedByName: [row.reportedBy?.firstName, row.reportedBy?.lastName]
            .filter(Boolean)
            .join(" "),
        assigneeNames: row.assignees
            .map((assignment) =>
                [assignment.person?.firstName, assignment.person?.lastName]
                    .filter(Boolean)
                    .join(" ")
            )
            .filter(Boolean)
            .join(" "),
        createdAt: row.createdAt,
        plannedAt: row.plannedAt,
    }));
}

async function buildEquipmentDocuments() {
    const rows = await prisma.equipment.findMany({
        include: { type: true, location: true },
    });

    return rows.map((row) => ({
        id: row.id,
        inventoryCode: row.inventoryCode || "",
        status: row.status,
        typeName: row.type?.name || "",
        category: row.type?.category || "",
        locationName: row.location?.name || "",
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    }));
}

async function buildPersonDocuments() {
    const rows = await prisma.person.findMany({
        include: { department: true },
    });

    return rows.map((row) => ({
        id: row.id,
        firstName: row.firstName || "",
        lastName: row.lastName || "",
        fullName: [row.firstName, row.lastName].filter(Boolean).join(" "),
        email: row.email || "",
        phoneNumber: row.phoneNumber || "",
        departmentName: row.department?.name || "",
        isTechnician: Boolean(row.isTechnician),
        isRetired: Boolean(row.isRetired),
        createdAt: row.createdAt,
    }));
}

async function buildUserDocuments() {
    const rows = await prisma.userAccount.findMany({
        select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            role: true,
            isBlocked: true,
            createdAt: true,
        },
    });

    return rows.map((row) => ({
        id: row.id,
        email: row.email || "",
        firstName: row.firstName || "",
        lastName: row.lastName || "",
        fullName: [row.firstName, row.lastName].filter(Boolean).join(" "),
        role: row.role,
        isBlocked: Boolean(row.isBlocked),
        createdAt: row.createdAt,
    }));
}

async function buildLocationDocuments() {
    const rows = await prisma.location.findMany();
    return rows.map((row) => ({ id: row.id, name: row.name || "" }));
}

async function buildDepartmentDocuments() {
    const rows = await prisma.department.findMany();
    return rows.map((row) => ({ id: row.id, name: row.name || "" }));
}

async function buildEquipmentTypeDocuments() {
    const rows = await prisma.equipmentType.findMany();
    return rows.map((row) => ({
        id: row.id,
        name: row.name || "",
        category: row.category || "",
    }));
}

async function buildDocumentDocuments() {
    const rows = await prisma.document.findMany({
        include: {
            uploadedBy: {
                select: { email: true, firstName: true, lastName: true },
            },
            intervention: { select: { id: true, description: true } },
            equipment: { select: { id: true, inventoryCode: true } },
        },
    });

    return rows.map((row) => ({
        id: row.id,
        originalName: row.originalName || "",
        filename: row.filename || "",
        mimetype: row.mimetype || "",
        uploadedByEmail: row.uploadedBy?.email || "",
        uploadedByName: [row.uploadedBy?.firstName, row.uploadedBy?.lastName]
            .filter(Boolean)
            .join(" "),
        interventionId: row.interventionId,
        equipmentId: row.equipmentId,
        uploadedAt: row.uploadedAt,
    }));
}

const DOCUMENT_BUILDERS = {
    intervention: buildInterventionDocuments,
    equipment: buildEquipmentDocuments,
    person: buildPersonDocuments,
    user: buildUserDocuments,
    location: buildLocationDocuments,
    department: buildDepartmentDocuments,
    equipmentType: buildEquipmentTypeDocuments,
    document: buildDocumentDocuments,
};

async function fetchDocuments(type) {
    const builder = DOCUMENT_BUILDERS[type];
    if (!builder) throw new Error(`No document builder for search type: ${type}`);
    return builder();
}

// ---- Reindexing ---------------------------------------------------------

async function bulkIndex(type, documents) {
    const definition = indexFor(type);

    for (let start = 0; start < documents.length; start += 500) {
        const chunk = documents.slice(start, start + 500);
        const body = [];
        for (const document of chunk) {
            body.push({ index: { _index: definition.index, _id: String(document.id) } });
            body.push(document);
        }

        const response = await client.bulk({ body, refresh: false });
        const result = bodyOf(response);
        if (result.errors) {
            const failed = (result.items || []).find((item) => item.index?.error);
            throw new Error(
                failed
                    ? `Bulk index failed: ${failed.index.error.reason}`
                    : "Bulk index failed"
            );
        }
    }
}

async function removeStaleDocuments(type, documents) {
    const definition = indexFor(type);
    const ids = documents.map((document) => String(document.id));

    await client.deleteByQuery({
        index: definition.index,
        body: {
            query:
                ids.length > 0
                    ? { bool: { must_not: { ids: { values: ids } } } }
                    : { match_all: {} },
        },
        conflicts: "proceed",
        refresh: false,
    });
}

async function reindexType(type) {
    indexFor(type);

    if (inFlight.has(type)) return inFlight.get(type);

    const promise = (async () => {
        await ensureIndex(type);
        const documents = await fetchDocuments(type);
        await bulkIndex(type, documents);
        await removeStaleDocuments(type, documents);
        await client.indices.refresh({ index: indexFor(type).index });
        logger.info(`OpenSearch: indexed ${documents.length} ${type} document(s)`);
        return documents.length;
    })().finally(() => {
        inFlight.delete(type);
    });

    inFlight.set(type, promise);
    return promise;
}

async function reindexAll() {
    await ensureIndices();

    const result = { indexed: {}, errors: [] };
    for (const type of SEARCHABLE_TYPES) {
        try {
            result.indexed[type] = await reindexType(type);
        } catch (error) {
            logger.error(`OpenSearch: failed to reindex ${type}: ${error.message}`);
            result.errors.push({ type, message: error.message });
        }
    }
    return result;
}

// ---- Querying -----------------------------------------------------------

function buildQuery(term, definition) {
    return {
        bool: {
            should: [
                {
                    multi_match: {
                        query: term,
                        fields: definition.searchFields,
                        fuzziness: "AUTO",
                        operator: "and",
                    },
                },
                {
                    multi_match: {
                        query: term,
                        fields: definition.prefixFields,
                        type: "phrase_prefix",
                    },
                },
                {
                    multi_match: {
                        query: term,
                        fields: definition.searchFields,
                        type: "best_fields",
                        operator: "or",
                    },
                },
            ],
            minimum_should_match: 1,
        },
    };
}

function totalHits(hits) {
    if (typeof hits.total === "number") return hits.total;
    return hits.total?.value || 0;
}

async function searchIds(type, term, { size = MAX_HITS } = {}) {
    const definition = indexFor(type);
    const query = String(term || "").trim();
    if (!query) return [];

    const response = await client.search({
        index: definition.index,
        body: {
            _source: false,
            size,
            query: buildQuery(query, definition),
        },
    });

    const body = bodyOf(response);
    return (body.hits?.hits || [])
        .map((hit) => Number(hit._id))
        .filter((id) => Number.isFinite(id));
}

async function searchAll(term, { types, limit = 5 } = {}) {
    const query = String(term || "").trim();
    if (!query) return [];

    const requested =
        Array.isArray(types) && types.length > 0
            ? types.filter((type) => INDEX_DEFINITIONS[type])
            : SEARCHABLE_TYPES;

    await Promise.all(requested.map((type) => ensureIndex(type)));

    return Promise.all(
        requested.map(async (type) => {
            const definition = indexFor(type);
            const response = await client.search({
                index: definition.index,
                body: {
                    size: limit,
                    track_total_hits: true,
                    query: buildQuery(query, definition),
                    highlight: {
                        fields: Object.fromEntries(
                            definition.searchFields.map((field) => [
                                field.split("^")[0],
                                {},
                            ])
                        ),
                    },
                },
            });

            const body = bodyOf(response);
            return {
                type,
                label: definition.label,
                total: totalHits(body.hits || {}),
                hits: (body.hits?.hits || []).map((hit) => ({
                    id: Number(hit._id),
                    score: hit._score,
                    source: hit._source,
                    highlight: hit.highlight || null,
                })),
            };
        })
    );
}

async function getStatus() {
    const available = await isAvailable({ force: true });
    if (!available) {
        return { available: false, node, indices: {} };
    }

    const indices = {};
    for (const type of SEARCHABLE_TYPES) {
        try {
            const response = await client.count({ index: indexFor(type).index });
            const body = bodyOf(response);
            indices[type] = body.count;
        } catch (error) {
            indices[type] = null;
        }
    }

    return { available: true, node, indices };
}

module.exports = {
    ensureIndices,
    reindexType,
    reindexAll,
    searchIds,
    searchAll,
    getStatus,
    MAX_HITS,
};
