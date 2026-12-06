const prisma = require("../../lib/prisma");
const { resolveSearchIds } = require("../search/search-query");

//getAllEquipmentTypes, optionally narrowed by an OpenSearch query.
async function getAllEquipmentTypes(search) {
    const where = {};
    const term = typeof search === "string" ? search.trim() : "";
    if (term) {
        const matchingIds = await resolveSearchIds("equipmentType", term, {
            limit: 2000,
        });
        if (matchingIds !== null) where.id = { in: matchingIds };
    }
    return await prisma.equipmentType.findMany({ where });
}

//createEquipmentType
async function createEquipmentType(equipmentType) {
    return await prisma.equipmentType.create({
        data: {
            name: equipmentType.name,
            category: equipmentType.category,
        },
    });
}

//deleteEquipmentType
async function deleteEquipmentType(equipmentTypeId) {
    return await prisma.equipmentType.delete({
        where: {
            id: parseInt(equipmentTypeId),
        },
    });
}

module.exports = {
    getAllEquipmentTypes,
    createEquipmentType,
    deleteEquipmentType,
};
