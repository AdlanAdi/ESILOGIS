const express = require('express');
const departmentsRouter = express.Router();
const { Role } = require("@prisma/client");
const prisma = require("../../lib/prisma");
const logger = require("../../utils/logger");
const { resolveSearchIds } = require("../search/search-query");
const {
    restrictTo,
    authenticate,
} = require("../../middleware/auth.middleware");

departmentsRouter.get('/', authenticate, restrictTo(Role.ADMIN), async (req, res) => {
    try {
        const where = {};
        const term =
            typeof req.query.search === "string" ? req.query.search.trim() : "";
        if (term) {
            const matchingIds = await resolveSearchIds("department", term, {
                limit: 2000,
            });
            if (matchingIds !== null) where.id = { in: matchingIds };
        }

        const departments = await prisma.department.findMany({ where });
        res.status(200).json({
            success: true,
            data: departments,
        });
        logger.info(`Fetched all departments: ${departments.length} found`);
    } catch (error) {
        logger.error(`Error fetching departments: ${error.message}`);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
});

departmentsRouter.post('/', authenticate, restrictTo(Role.ADMIN), async (req, res) => {
    try {
        const { name } = req.body;
        const newDepartment = await prisma.department.create({
            data: {
                name,
            },
        });
        res.status(201).json({
            success: true,
            data: newDepartment,
        });
        logger.info(`Created new department: ${newDepartment.name}`);

    }catch(error){
        logger.error(`Error fetching department: ${error.message}`);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
});

departmentsRouter.put('/:id', authenticate, restrictTo(Role.ADMIN), async (req, res) => {
    const { id } = req.params;
    const { name } = req.body;
    try {
        const updatedDepartment = await prisma.department.update({
            where: { id: parseInt(id) },
            data: { name },
        });
        res.status(200).json({
            success: true,
            data: updatedDepartment,
        });
        logger.info(`Updated department ${id}: ${updatedDepartment.name}`);
    } catch (error) {
        logger.error(`Error updating department ${id}: ${error.message}`);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
});

module.exports = departmentsRouter;