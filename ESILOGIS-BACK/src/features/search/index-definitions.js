// src/features/search/index-definitions.js
//
// One OpenSearch index per searchable entity. Keeping them separate keeps the
// mappings small and makes a per-entity reindex cheap.
//
// Boosts live in the query (see search.service.js), not in the mapping, so they
// can be tuned without rebuilding the index.

const PREFIX = process.env.OPENSEARCH_INDEX_PREFIX || "esilogis";

const text = { type: "text" };
const keyword = { type: "keyword" };
const integer = { type: "integer" };
const date = { type: "date" };
const bool = { type: "boolean" };

const INDEX_DEFINITIONS = {
    intervention: {
        index: `${PREFIX}-interventions`,
        label: "Interventions",
        properties: {
            id: integer,
            description: text,
            status: keyword,
            priority: keyword,
            type: keyword,
            locationName: text,
            equipmentInventoryCode: text,
            reportedByEmail: text,
            reportedByName: text,
            assigneeNames: text,
            createdAt: date,
            plannedAt: date,
        },
        searchFields: [
            "description^4",
            "locationName^2",
            "equipmentInventoryCode^3",
            "reportedByEmail^2",
            "reportedByName^2",
            "assigneeNames^2",
        ],
        prefixFields: [
            "description^3",
            "locationName^2",
            "equipmentInventoryCode^3",
            "reportedByName",
            "assigneeNames",
        ],
    },
    equipment: {
        index: `${PREFIX}-equipment`,
        label: "Equipment",
        properties: {
            id: integer,
            inventoryCode: text,
            status: keyword,
            typeName: text,
            category: text,
            locationName: text,
            createdAt: date,
            updatedAt: date,
        },
        searchFields: [
            "inventoryCode^4",
            "typeName^2",
            "category^2",
            "locationName^2",
            "status",
        ],
        prefixFields: [
            "inventoryCode^4",
            "typeName^2",
            "category^2",
            "locationName^2",
        ],
    },
    person: {
        index: `${PREFIX}-people`,
        label: "Technical staff",
        properties: {
            id: integer,
            firstName: text,
            lastName: text,
            fullName: text,
            email: text,
            phoneNumber: text,
            departmentName: text,
            isTechnician: bool,
            isRetired: bool,
            createdAt: date,
        },
        searchFields: [
            "fullName^3",
            "firstName^2",
            "lastName^2",
            "email^2",
            "phoneNumber",
            "departmentName",
        ],
        prefixFields: [
            "fullName^3",
            "firstName^2",
            "lastName^2",
            "email^2",
            "departmentName",
        ],
    },
    user: {
        index: `${PREFIX}-users`,
        label: "Users",
        properties: {
            id: integer,
            email: text,
            firstName: text,
            lastName: text,
            fullName: text,
            role: keyword,
            isBlocked: bool,
            createdAt: date,
        },
        searchFields: [
            "email^4",
            "fullName^3",
            "firstName^2",
            "lastName^2",
            "role",
        ],
        prefixFields: ["email^4", "fullName^3", "firstName^2", "lastName^2"],
    },
    location: {
        index: `${PREFIX}-locations`,
        label: "Locations",
        properties: { id: integer, name: text },
        searchFields: ["name^3"],
        prefixFields: ["name^3"],
    },
    department: {
        index: `${PREFIX}-departments`,
        label: "Departments",
        properties: { id: integer, name: text },
        searchFields: ["name^3"],
        prefixFields: ["name^3"],
    },
    equipmentType: {
        index: `${PREFIX}-equipment-types`,
        label: "Equipment types",
        properties: { id: integer, name: text, category: text },
        searchFields: ["name^3", "category^2"],
        prefixFields: ["name^3", "category^2"],
    },
    document: {
        index: `${PREFIX}-documents`,
        label: "Files",
        properties: {
            id: integer,
            originalName: text,
            filename: text,
            mimetype: keyword,
            uploadedByEmail: text,
            uploadedByName: text,
            interventionId: integer,
            equipmentId: integer,
            uploadedAt: date,
        },
        searchFields: [
            "originalName^4",
            "filename^3",
            "uploadedByEmail^2",
            "uploadedByName^2",
            "mimetype",
        ],
        prefixFields: ["originalName^4", "filename^3", "uploadedByName^2"],
    },
};

const SEARCHABLE_TYPES = Object.keys(INDEX_DEFINITIONS);

function indexFor(type) {
    const definition = INDEX_DEFINITIONS[type];
    if (!definition) {
        throw new Error(`Unknown search type: ${type}`);
    }
    return definition;
}

module.exports = {
    INDEX_DEFINITIONS,
    SEARCHABLE_TYPES,
    indexFor,
};
