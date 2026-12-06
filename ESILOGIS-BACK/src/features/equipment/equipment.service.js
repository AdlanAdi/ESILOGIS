const prisma = require("../../lib/prisma");
const { EquipmentStatus } = require("@prisma/client");
const { resolveSearchIds } = require("../search/search-query");

// ---- List query helpers -------------------------------------------------
const EQUIPMENT_STATUS_VALUES = new Set(Object.values(EquipmentStatus));

const EQUIPMENT_SORT_FIELDS = new Set([
  "inventoryCode",
  "status",
  "createdAt",
  "updatedAt",
]);

const EQUIPMENT_LIST_INCLUDE = {
  type: true,
  location: true,
};

function buildEquipmentWhere({ status, search, typeId, locationId } = {}) {
  const where = {};

  if (status && EQUIPMENT_STATUS_VALUES.has(status)) {
    where.status = status;
  }
  if (typeId !== undefined) {
    where.typeId = parseInt(typeId);
  }
  if (locationId !== undefined) {
    where.locationId = parseInt(locationId);
  }

  const term = typeof search === "string" ? search.trim() : "";
  if (term) {
    where.OR = [
      { inventoryCode: { contains: term, mode: "insensitive" } },
      { type: { name: { contains: term, mode: "insensitive" } } },
      { location: { name: { contains: term, mode: "insensitive" } } },
    ];
  }

  return where;
}

async function buildEquipmentWhereWithSearch({ status, search, typeId, locationId } = {}) {
  const baseWhere = buildEquipmentWhere({ status, typeId, locationId });

  const term = typeof search === "string" ? search.trim() : "";
  if (!term) return baseWhere;

  // OpenSearch is authoritative; null means it is unreachable and we degrade
  // to the text filter below.
  const matchingIds = await resolveSearchIds("equipment", term, { limit: 2000 });
  if (matchingIds !== null) {
    return {
      ...baseWhere,
      id: { in: matchingIds },
    };
  }

  baseWhere.OR = [
    { inventoryCode: { contains: term, mode: "insensitive" } },
    { type: { name: { contains: term, mode: "insensitive" } } },
    { location: { name: { contains: term, mode: "insensitive" } } },
  ];
  return baseWhere;
}

function buildEquipmentOrderBy(sort, dir) {
  const field = EQUIPMENT_SORT_FIELDS.has(sort) ? sort : "inventoryCode";
  return { [field]: dir === "asc" ? "asc" : "desc" };
}

async function findEquipmentPage({ where, page, limit, skip, sort, dir }) {
  const [data, total] = await Promise.all([
    prisma.equipment.findMany({
      where,
      include: EQUIPMENT_LIST_INCLUDE,
      orderBy: buildEquipmentOrderBy(sort, dir),
      skip,
      take: limit,
    }),
    prisma.equipment.count({ where }),
  ]);

  return { data, total };
}

// Create a new equipment
async function createEquipment(data) {
  if (!data.inventoryCode || !data.locationId || !data.typeId) {
    throw new Error(
      "required fields missing: inventoryCode, locationId, typeId"
    );
  }
  return await prisma.equipment.create({
    data: {
      inventoryCode: data.inventoryCode,
      // Using proper Prisma relations with connect
      location: {
        connect: { id: parseInt(data.locationId) },
      },
      type: {
        connect: { id: parseInt(data.typeId) },
      },
      status: data.status,
      acquisitionDate: new Date(data.acquisitionDate),
      commissionDate: new Date(data.commissionDate),
    },
    include: {
      type: true,
      location: true,
    },
  });
}

// Get all equipment (paginated)
async function getEquipments(query = {}) {
  const where = await buildEquipmentWhereWithSearch(query);
  return findEquipmentPage({ ...query, where });
}

// Get a single equipment by ID
async function getEquipmentById(equipmentId) {
  return await prisma.equipment.findUnique({
    where: {
      id: parseInt(equipmentId),
    },
    include: {
      type: true,
      location: true,
    },
  });
}

// Delete an equipment by ID
async function deleteEquipment(equipmentId) {
  return await prisma.equipment.delete({
    where: {
      id: parseInt(equipmentId),
    },
  });
}

// Update equipment details
async function updateEquipment(equipmentId, data) {
  // Create an empty update data object
  const updateData = {};
  
  // Only include fields that are explicitly provided
  if (data.status !== undefined) {
    updateData.status = data.status;
  }
  
  // Handle type relationship only if typeId is provided
  if (data.typeId !== undefined) {
    updateData.type = {
      connect: { id: parseInt(data.typeId) },
    };
  }
  
  // Handle date fields only if they are provided
  if (data.acquisitionDate !== undefined) {
    updateData.acquisitionDate = data.acquisitionDate ? new Date(data.acquisitionDate) : null;
  }
  
  if (data.commissionDate !== undefined) {
    updateData.commissionDate = data.commissionDate ? new Date(data.commissionDate) : null;
  }
  
  return await prisma.equipment.update({
    where: {
      id: parseInt(equipmentId),
    },
    data: updateData,
    include: {
      type: true,
    },
  });
}

async function getEquipmentsByLocationId(locationId, query = {}) {
  const where = {
    locationId: parseInt(locationId),
    ...buildEquipmentWhere(query),
  };
  return findEquipmentPage({ ...query, where });
}


// Aggregate counts by status, computed in the database.
// The dashboard used to download every equipment row and count in the browser;
// once the list endpoint is paginated that would silently under-report.
async function getEquipmentStats() {
  const groups = await prisma.equipment.groupBy({
    by: ["status"],
    _count: { _all: true },
  });

  const byStatus = {};
  for (const status of Object.values(EquipmentStatus)) {
    byStatus[status] = 0;
  }

  let total = 0;
  for (const group of groups) {
    byStatus[group.status] = group._count._all;
    total += group._count._all;
  }

  return { total, byStatus };
}

module.exports = {
  createEquipment,
  getEquipments,
  getEquipmentById,
  deleteEquipment,
  updateEquipment,
  getEquipmentsByLocationId,
  getEquipmentStats,
};
