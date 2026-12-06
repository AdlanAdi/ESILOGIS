// src/features/interventions/intervention.service.js
const {
    Prisma,
    InterventionStatus,
    InterventionType,
    InterventionPriority,
    EquipmentStatus,
    Role,
} = require("@prisma/client");
const prisma = require("../../lib/prisma");
const logger = require("../../utils/logger");
const { PERSON_SAFE_SELECT, USER_ACCOUNT_SAFE_SELECT } = require("../../lib/selects");
const {
    sendNotificationToAdmins,
    notifyTechniciansAssigned,
} = require("../notifications/notifications.service");
const { resolveSearchIds } = require("../search/search-query");

// ---- List query helpers -------------------------------------------------
// Whitelists keep user input out of Prisma's where/orderBy structure: a query
// string can never inject an arbitrary column name or enum value.

const INTERVENTION_STATUS_VALUES = new Set(Object.values(InterventionStatus));
const INTERVENTION_PRIORITY_VALUES = new Set(
    Object.values(InterventionPriority)
);

const INTERVENTION_SORT_FIELDS = new Set([
    "createdAt",
    "updatedAt",
    "status",
    "priority",
]);

const INTERVENTION_LIST_INCLUDE = {
    reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
    assignees: { include: { person: { select: PERSON_SAFE_SELECT } } },
    equipment: true,
    location: true,
};

function buildInterventionWhere({ status, priority, search, excludeStatus } = {}) {
    const where = {};

    if (status && INTERVENTION_STATUS_VALUES.has(status)) {
        where.status = status;
    }
    if (priority && INTERVENTION_PRIORITY_VALUES.has(priority)) {
        where.priority = priority;
    }

    // Comma-separated list, e.g. ?excludeStatus=COMPLETED,CANCELLED. Used by
    // lists that only show still-open work, so paging totals stay honest.
    const excluded = String(excludeStatus ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter((value) => INTERVENTION_STATUS_VALUES.has(value));
    if (excluded.length > 0 && !where.status) {
        where.status = { notIn: excluded };
    }

    const term = typeof search === "string" ? search.trim() : "";
    if (term) {
        where.OR = [
            { description: { contains: term, mode: "insensitive" } },
            {
                equipment: {
                    inventoryCode: { contains: term, mode: "insensitive" },
                },
            },
            { location: { name: { contains: term, mode: "insensitive" } } },
        ];
    }

    return where;
}

// Returns a Prisma-compatible where clause. OpenSearch is authoritative: when
// it is reachable we filter strictly by the ids it returns (an empty result is
// a real "no matches"). Only when OpenSearch is unreachable (null) do we fall
// back to the original text filter, so a stopped search container degrades
// search quality instead of breaking the page.
async function buildInterventionWhereWithSearch({ status, priority, search, excludeStatus } = {}) {
    const baseWhere = buildInterventionWhere({ status, priority, excludeStatus });

    const term = typeof search === "string" ? search.trim() : "";
    if (!term) return baseWhere;

    const matchingIds = await resolveSearchIds("intervention", term, { limit: 2000 });
    if (matchingIds !== null) {
        return {
            ...baseWhere,
            id: { in: matchingIds },
        };
    }

    // OpenSearch unavailable: fall back to the original text-based filter.
    baseWhere.OR = [
        { description: { contains: term, mode: "insensitive" } },
        { equipment: { inventoryCode: { contains: term, mode: "insensitive" } } },
        { location: { name: { contains: term, mode: "insensitive" } } },
    ];
    return baseWhere;
}

function buildInterventionOrderBy(sort, dir) {
    const field = INTERVENTION_SORT_FIELDS.has(sort) ? sort : "createdAt";
    return { [field]: dir === "asc" ? "asc" : "desc" };
}

// Fetch one page plus the total row count in parallel.
async function findInterventionsPage({ where, page, limit, skip, sort, dir }) {
    const [data, total] = await Promise.all([
        prisma.intervention.findMany({
            where,
            include: INTERVENTION_LIST_INCLUDE,
            orderBy: buildInterventionOrderBy(sort, dir),
            skip,
            take: limit,
        }),
        prisma.intervention.count({ where }),
    ]);

    return { data, total };
}

// Get all corrective interventions (admin)
async function getAllInterventions(query = {}) {
    const where = {
        type: InterventionType.CORRECTIVE,
        ...await buildInterventionWhereWithSearch(query),
    };

    return findInterventionsPage({ ...query, where });
}

// Get intervention by ID
async function getInterventionById(interventionId) {
    return await prisma.intervention.findUnique({
        where: {
            id: parseInt(interventionId),
        },
        include: {
            reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
            assignees: {
                include: {
                    person: { select: PERSON_SAFE_SELECT },
                },
            },
            equipment: true,
            location: true,
            history: {
                include: {
                    loggedBy: { select: PERSON_SAFE_SELECT },
                },
                orderBy: {
                    loggedAt: "desc",
                },
            },
        },
    });
}

async function getPlannedInterventions(query = {}) {
    const where = {
        type: InterventionType.PREVENTIVE,
        ...await buildInterventionWhereWithSearch(query),
    };

    return findInterventionsPage({ ...query, where });
}

// Create an intervention
async function createIntervention(data) {
    // Validate required fields
    if (!data.description || !data.locationId) {
        throw new Error(
            "Required fields are missing (description, locationId)"
        );
    }
    // A single INSERT needs no explicit transaction; wrapping it only added
    // BEGIN/COMMIT round trips.
    const intervention = await prisma.intervention.create({
        data: {
            description: data.description,
            type: InterventionType.CORRECTIVE,
            recurrenceInterval: 0,
            isRecurring: false,
            priority: data.priority || InterventionPriority.MEDIUM,
            status: InterventionStatus.PENDING,
            createdAt: new Date(),
            updatedAt: new Date(),
            plannedAt: null,
            location: {
                connect: { id: parseInt(data.locationId) },
            },
            equipment: data.equipmentId
                ? {
                      connect: {
                          id: parseInt(data.equipmentId),
                      },
                  }
                : undefined,
            reportedBy: {
                connect: { id: data.reportedById },
            },
        },
        include: {
            location: true,
            equipment: true,
        },
    });
    try {
        const message = `${intervention.description} at ${intervention.location?.name || "Unknown location"}`;
        await sendNotificationToAdmins(message, intervention);
    } catch (error) {
        // Log but don't fail the operation if notification fails
        logger.error(`Failed to send admin notification: ${error.message}`);
    }
    return intervention;
}

// Planify intervention
async function planifyIntervention(data) {
    // Validate required fields
    if (!data.description || !data.locationId) {
        throw new Error(
            "Required fields are missing (description, locationId)"
        );
    }

    if (!data.plannedAt) {
        throw new Error("Planned date is required");
    }

    if (data.isRecurring === undefined) {
        throw new Error("Recurrence flag is required");
    }

    // Only validate recurrenceInterval if isRecurring is true
    if (data.isRecurring && !data.recurrenceInterval) {
        throw new Error(
            "Recurrence interval is required for recurring interventions"
        );
    }

    // Validate assignees is an array
    if (!Array.isArray(data.assignees) || data.assignees.length === 0) {
        throw new Error("At least one technician must be assigned");
    }

    try {
        return await prisma.$transaction(async (tx) => {
            // 1. Create the intervention WITHOUT assignees
            const intervention = await tx.intervention.create({
                data: {
                    description: data.description,
                    type: InterventionType.PREVENTIVE,
                    recurrenceInterval: data.isRecurring
                        ? data.recurrenceInterval
                        : 0,
                    isRecurring: data.isRecurring,
                    priority: data.priority || InterventionPriority.MEDIUM,
                    status: InterventionStatus.PENDING,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    plannedAt: new Date(data.plannedAt),
                    location: {
                        connect: { id: parseInt(data.locationId) },
                    },
                    equipment: data.equipmentId
                        ? { connect: { id: parseInt(data.equipmentId) } }
                        : undefined,
                    reportedBy: {
                        connect: { id: data.adminId },
                    }, // Use direct ID instead of connect
                },
            });

            // 2. Create assignment records in one INSERT. Deduplicate first so
            // a repeated technician id cannot trip the unique constraint.
            const assigneeIds = [
                ...new Set(data.assignees.map((id) => parseInt(id))),
            ];
            await tx.interventionAssignment.createMany({
                data: assigneeIds.map((personId) => ({
                    interventionId: intervention.id,
                    personId,
                })),
            });

            // 3. Handle equipment update
            if (data.equipmentId) {
                await tx.equipment.update({
                    where: { id: parseInt(data.equipmentId) },
                    data: {
                        nextScheduledMaintenance: new Date(data.plannedAt),
                        updatedAt: new Date(),
                    },
                });
            }

            // 4. Add history entry
            // await tx.interventionHistory.create({
            //     data: {
            //         interventionId: intervention.id,
            //         action: "PLANNED",
            //         notes: `Preventive maintenance planned for ${new Date(
            //             data.plannedAt
            //         ).toLocaleDateString()}`,
            //         loggedById: data.adminId,
            //         userAccountId: data.adminId,
            //     },
            // });

            // 5. Return the full intervention with all related data
            return await tx.intervention.findUnique({
                where: { id: intervention.id },
                include: {
                    location: true,
                    equipment: true,
                    assignees: {
                        include: { person: { select: PERSON_SAFE_SELECT } },
                    },
                    reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
                },
            });
        });
    } catch (error) {
        logger.error(`Error planning intervention: ${error.message}`);
        throw new Error(`Failed to plan intervention: ${error.message}`);
    }
}

async function updateIntervention(interventionId, data) {
    const updateData = {};

    if (data.description) updateData.description = data.description;
    if (data.priority) updateData.priority = data.priority;
    if (data.status) updateData.status = data.status;
    if (data.locationId) updateData.locationId = parseInt(data.locationId);
    if (data.equipmentId !== undefined) {
        updateData.equipmentId = data.equipmentId
            ? parseInt(data.equipmentId)
            : null;
    }
    updateData.updatedAt = new Date();

    // Fetch the intervention if needed
    let existingIntervention = null;
    if (
        (data.status === InterventionStatus.APPROVED ||
            data.status === InterventionStatus.COMPLETED) &&
        !data.equipmentId
    ) {
        existingIntervention = await prisma.intervention.findUnique({
            where: { id: interventionId },
            select: { equipmentId: true },
        });
    }

    const equipmentId = data.equipmentId
        ? parseInt(data.equipmentId)
        : existingIntervention?.equipmentId;

    if (data.status === InterventionStatus.CANCELLED) {
        updateData.cancelledAt = new Date();
    }
    if (data.status === InterventionStatus.DENIED) {
        updateData.deniedAt = new Date();
    }
    if (data.status === InterventionStatus.APPROVED) {
        updateData.approvedAt = new Date();
    }

    const equipmentStatus =
        data.status === InterventionStatus.APPROVED
            ? EquipmentStatus.OUT_OF_SERVICE
            : data.status === InterventionStatus.COMPLETED
            ? EquipmentStatus.IN_SERVICE
            : null;

    const update = (client) =>
        client.intervention.update({
            where: { id: interventionId },
            data: updateData,
            include: {
                equipment: true,
                location: true,
            },
        });

    // Only a status change that also moves the equipment needs a transaction,
    // so a failure cannot leave the two rows disagreeing. Plain edits stay a
    // single statement.
    if (equipmentStatus && equipmentId) {
        return await prisma.$transaction(async (tx) => {
            await tx.equipment.update({
                where: { id: equipmentId },
                data: { status: equipmentStatus, updatedAt: new Date() },
            });
            return update(tx);
        });
    }

    return update(prisma);
}

// Delete intervention
async function deleteIntervention(interventionId, userRole) {
    const intervention = await prisma.intervention.findUnique({
        where: { id: parseInt(interventionId) },
    });

    if (!intervention) {
        throw new Error("Intervention not found");
    }

    if (intervention.status !== InterventionStatus.PENDING) {
        throw new Error("Only pending interventions can be deleted");
    } else {
        if (userRole === Role.ADMIN) {
            return await prisma.intervention.update({
                where: { id: parseInt(interventionId) },
                data: {
                    status: InterventionStatus.CANCELLED,
                    cancelledAt: new Date(),
                },
            });
        }
        if (userRole === Role.TECHNICIAN) {
            return await prisma.intervention.update({
                where: { id: parseInt(interventionId) },
                data: {
                    status: InterventionStatus.DENIED,
                    deniedAt: new Date(),
                },
            });
        }
    }
}

async function assignIntervention(interventionIds, technicianIds, adminUserId) {
    // Validate input
    if (!Array.isArray(interventionIds) || interventionIds.length === 0) {
        throw new Error("Must provide at least one intervention ID");
    }

    if (!Array.isArray(technicianIds) || technicianIds.length === 0) {
        throw new Error("Must provide at least one technician ID");
    }

    // Verify all persons exist
    const persons = await prisma.person.findMany({
        where: {
            id: {
                in: technicianIds.map((id) => parseInt(id)),
            },
        },
        select: {
            ...PERSON_SAFE_SELECT,
            userAccount: {
                select: { id: true, email: true },
            },
        },
    });

    if (persons.length !== technicianIds.length) {
        throw new Error("One or more technicians not found");
    }

    // Verify all interventions exist
    const interventions = await prisma.intervention.findMany({
        where: {
            id: {
                in: interventionIds.map((id) => parseInt(id)),
            },
        },
    });

    if (interventions.length !== interventionIds.length) {
        throw new Error("One or more interventions not found");
    }

    // One intervention can be assigned to many technicians, so the work is
    // O(interventions × technicians). Do it in a single transaction: one
    // updateMany, one createMany for assignments, one createMany for history,
    // and one findMany to shape the response. The old code opened a
    // transaction per intervention with an upsert per technician.
    const ids = interventionIds.map((id) => parseInt(id));
    const personIds = [...new Set(technicianIds.map((id) => parseInt(id)))];

    const results = await prisma.$transaction(
        async (tx) => {
            await tx.intervention.updateMany({
                where: { id: { in: ids } },
                data: { status: InterventionStatus.IN_PROGRESS },
            });

            await tx.interventionAssignment.createMany({
                data: ids.flatMap((interventionId) =>
                    personIds.map((personId) => ({ interventionId, personId }))
                ),
                // Existing assignments are left untouched, matching the old
                // upsert that had an empty update object.
                skipDuplicates: true,
            });

            await tx.interventionHistory.createMany({
                data: ids.flatMap((interventionId) =>
                    persons.map((person) => ({
                        interventionId,
                        action: "ASSIGNED",
                        notes: `Assigned to ${person.firstName} ${person.lastName}`,
                        loggedById: person.id,
                        userAccountId: adminUserId,
                    }))
                ),
            });

            return tx.intervention.findMany({
                where: { id: { in: ids } },
                include: {
                    location: true,
                    equipment: true,
                    reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
                    assignees: { include: { person: { select: PERSON_SAFE_SELECT } } },
                },
                orderBy: { id: "asc" },
            });
        },
        { timeout: 30000 }
    );

    // Preserve the caller's order: ordered[i] belongs to interventionIds[i].
    const byId = new Map(results.map((row) => [row.id, row]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

    // Notify after commit: one INSERT for all notification rows, then the
    // emails are queued. Nothing here can roll back the assignment.
    try {
        await notifyTechniciansAssigned(persons, ordered);
    } catch (error) {
        logger.error(`Failed to notify assignees: ${error.message}`);
    }

    return ordered;
}

// Pause an intervention
async function pauseIntervention(interventionId, userId) {
    // a transaction is needed to ensure atomicity
    const result = await prisma.$transaction(async (tx) => {
        // we can pause an intervention only if its current status is IN_PROGRESS
        const intervention = await tx.intervention.findUnique({
            where: { id: parseInt(interventionId) },
            select: { status: true },
        });
        if (intervention.status !== InterventionStatus.IN_PROGRESS) {
            throw new Error("Intervention must be in progress to be paused");
        }
        // Update the intervention status to PAUSED
        const updatedIntervention = await tx.intervention.update({
            where: { id: parseInt(interventionId) },
            data: {
                status: InterventionStatus.PAUSED,
                updatedAt: new Date(),
            },
            include: {
                location: true,
                equipment: true,
                reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
                assignees: {
                    include: {
                        person: { select: PERSON_SAFE_SELECT },
                    },
                },
                pauses: true,
            },
        });

        await tx.pause.create({
            data: {
                interventionId: parseInt(interventionId),
                pausedAt: new Date(),
            },
        });

        // getting the personId
        const user = await tx.userAccount.findUnique({
            where: { id: userId },
            select: { person: { select: { id: true } } },
        });

        const personId = user.person.id;
        // Create a history entry for the pause action
        await tx.interventionHistory.create({
            data: {
                interventionId: parseInt(interventionId),
                action: "PAUSED",
                loggedById: parseInt(personId),
                userAccountId: userId,
            },
        });

        return updatedIntervention;
    });
}

// Resume an intervention
async function resumeIntervention(interventionId, userId) {
    // First, check if the intervention is currently paused
    const intervention = await prisma.intervention.findUnique({
        where: { id: parseInt(interventionId) },
        select: { status: true },
    });

    if (intervention.status !== InterventionStatus.PAUSED) {
        throw new Error("Intervention must be paused to be resumed");
    }

    // Get the user's person record before starting the transaction
    const user = await prisma.userAccount.findUnique({
        where: { id: userId },
        select: { person: { select: { id: true } } },
    });

    if (!user || !user.person) {
        throw new Error("User not found or has no associated person record");
    }

    const personId = user.person.id;

    // Find the most recent pause record for this intervention
    const pauseRecord = await prisma.pause.findFirst({
        where: {
            interventionId: parseInt(interventionId),
            resumedAt: null, // Only get pauses that haven't been resumed
        },
        orderBy: { pausedAt: "desc" },
    });

    if (!pauseRecord) {
        throw new Error("No active pause record found for this intervention");
    }

    // Now perform the transaction
    return await prisma.$transaction(async (tx) => {
        // Update intervention status
        const updatedIntervention = await tx.intervention.update({
            where: { id: parseInt(interventionId) },
            data: {
                status: InterventionStatus.IN_PROGRESS,
                updatedAt: new Date(),
            },
            include: {
                location: true,
                equipment: true,
                reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
                assignees: {
                    include: {
                        person: { select: PERSON_SAFE_SELECT },
                    },
                },
            },
        });

        // Update the specific pause record using its ID
        await tx.pause.update({
            where: { id: pauseRecord.id }, // Use the pause record's ID
            data: {
                resumedAt: new Date(),
            },
        });

        // Create history entry
        await tx.interventionHistory.create({
            data: {
                interventionId: parseInt(interventionId),
                action: "RESUMED",
                loggedById: personId,
                userAccountId: userId,
            },
        });

        return updatedIntervention;
    });
}
// Resolve an intervention
async function resolveIntervention(interventionId, resolutionData, userId) {
    const { equipmentId, action, partsUsed, notes } = resolutionData;

    // Get the complete intervention with assignees and all needed fields
    const intervention = await prisma.intervention.findUnique({
        where: { id: parseInt(interventionId) },
        include: {
            assignees: {
                include: {
                    person: { select: PERSON_SAFE_SELECT }
                }
            },
            location: true,
            equipment: true,
            reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
        },
    });

    if (!intervention) {
        throw new Error("Intervention not found");
    }

    // Get user's person record and role
    const user = await prisma.userAccount.findUnique({
        where: { id: userId },
        select: {
            role: true,
            person: { select: { id: true } },
        },
    });
    
    // Check permission: either admin or one of the assigned persons
    const isAdmin = user.role === Role.ADMIN;

    // Check if user's person is among the assignees
    const isAssignedPerson =
        user.person &&
        intervention.assignees.some(
            (assignment) => assignment.personId === user.person.id
        );

    if (!isAdmin && !isAssignedPerson) {
        throw new Error(
            "Only administrators or assigned persons can resolve this intervention"
        );
    }

    // Start a transaction
    return await prisma.$transaction(async (tx) => {
        // Update the intervention
        const updatedIntervention = await tx.intervention.update({
            where: { id: interventionId },
            data: {
                status: InterventionStatus.COMPLETED,
                partsUsed: partsUsed || null,
                resolutionSummary: action || null,
                resolvedAt: new Date(),
                updatedAt: new Date(),
            },
            include: {
                equipment: true,
                location: true,
                reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
                assignees: {
                    include: {
                        person: { select: PERSON_SAFE_SELECT },
                    },
                },
            },
        });

        // If there's equipment, update its status
        if (equipmentId) {
            await tx.equipment.update({
                where: { id: parseInt(equipmentId) },
                data: {
                    status: EquipmentStatus.IN_SERVICE,
                    updatedAt: new Date(),
                },
            });
        }

        // Determine who logged this resolution
        const loggedById = user.person?.id;

        if (!loggedById) {
            throw new Error("No person profile found for this user");
        }

        // Create history entry
        const history = await tx.interventionHistory.create({
            data: {
                interventionId,
                action: action || "RESOLVED",
                partsUsed,
                notes,
                loggedById: loggedById,
                userAccountId: userId,
            },
        });
        
        // Handle recurring interventions
        let newIntervention = null;
        if (intervention.isRecurring && intervention.recurrenceInterval > 0) {
            // Calculate the next planned date based on the original plannedAt date
            // This prevents date drift from actual completion dates
            const nextPlannedDate = new Date(intervention.plannedAt);
            nextPlannedDate.setDate(nextPlannedDate.getDate() + intervention.recurrenceInterval);
            
            // Create a new pending intervention
            newIntervention = await tx.intervention.create({
                data: {
                    description: intervention.description,
                    type: intervention.type,
                    recurrenceInterval: intervention.recurrenceInterval,
                    isRecurring: intervention.isRecurring,
                    priority: intervention.priority,
                    status: InterventionStatus.PENDING,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    plannedAt: nextPlannedDate,
                    locationId: intervention.locationId,
                    equipmentId: intervention.equipmentId,
                    reportedById: intervention.reportedById,
                },
            });
            
            // Copy all the assignees to the new intervention in one INSERT.
            if (intervention.assignees.length > 0) {
                await tx.interventionAssignment.createMany({
                    data: intervention.assignees.map((assignee) => ({
                        interventionId: newIntervention.id,
                        personId: assignee.personId,
                    })),
                });
            }
            
            // If there's equipment, update the next scheduled maintenance date
            if (intervention.equipmentId) {
                await tx.equipment.update({
                    where: { id: intervention.equipmentId },
                    data: {
                        nextScheduledMaintenance: nextPlannedDate,
                        updatedAt: new Date(),
                    },
                });
            }
            
            // Add history entry for the creation of the recurring intervention
            await tx.interventionHistory.create({
                data: {
                    interventionId: newIntervention.id,
                    action: "CREATED_RECURRING",
                    notes: `Auto-created from recurring intervention #${intervention.id}`,
                    loggedById: loggedById,
                    userAccountId: userId,
                },
            });
            
            // Get the complete new intervention with all associations
            newIntervention = await tx.intervention.findUnique({
                where: { id: newIntervention.id },
                include: {
                    equipment: true,
                    location: true,
                    reportedBy: { select: USER_ACCOUNT_SAFE_SELECT },
                    assignees: {
                        include: {
                            person: { select: PERSON_SAFE_SELECT },
                        },
                    },
                },
            });
            
            logger.info(`Created new recurring intervention #${newIntervention.id} scheduled for ${nextPlannedDate}`);
        }

        return { 
            intervention: updatedIntervention, 
            history
        };
    });
}

// Get interventions assigned to a user
async function getMyAssignedInterventions(userId, query = {}) {
    // First get the person_id associated with this user account
    const person = await prisma.person.findUnique({
        where: {
            userAccountId: userId,
        },
        select: { id: true },
    });

    if (!person) {
        throw new Error("No person profile found for this user");
    }

    const where = {
        assignees: {
            some: {
                personId: person.id,
            },
        },
        ...await buildInterventionWhereWithSearch(query),
    };

    return findInterventionsPage({ ...query, where });
}

// Get interventions reported by a user
async function getMyReportedInterventions(userId, query = {}) {
    const where = {
        reportedById: userId,
        ...await buildInterventionWhereWithSearch(query),
    };

    return findInterventionsPage({ ...query, where });
}

// ---- Dashboard statistics ---------------------------------------------
// Counts are grouped in the database and the average resolution time is a
// single SQL aggregate. Both replace the dashboard's client-side counting
// over full lists, which breaks once those lists are paginated.

function emptyInterventionStats() {
    const byStatus = {};
    for (const status of Object.values(InterventionStatus)) {
        byStatus[status] = 0;
    }
    return { total: 0, byStatus, avgResolutionMinutes: 0 };
}

async function averageResolutionMinutes({ role, userId, personId }) {
    const conditions = [
        Prisma.sql`status = 'COMPLETED'`,
        Prisma.sql`resolved_at IS NOT NULL`,
    ];

    if (role === Role.ADMIN) {
        conditions.push(Prisma.sql`type = 'CORRECTIVE'`);
    } else if (role === Role.TECHNICIAN) {
        if (!personId) return 0;
        conditions.push(
            Prisma.sql`intervention_id IN (
                SELECT intervention_id FROM intervention_assignment
                WHERE person_id = ${personId}
            )`
        );
    } else {
        conditions.push(Prisma.sql`reported_by_user_id = ${userId}`);
    }

    const [row] = await prisma.$queryRaw(
        Prisma.sql`SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 60)::float AS avg_minutes
                   FROM intervention
                   WHERE ${Prisma.join(conditions, " AND ")}`
    );

    return row?.avg_minutes ?? 0;
}

async function getInterventionStats(user = {}) {
    const { id: userId, role } = user;

    // Same scoping as the list endpoints the dashboard used to call.
    let where;
    let personId = null;

    if (role === Role.ADMIN) {
        where = { type: InterventionType.CORRECTIVE };
    } else if (role === Role.TECHNICIAN) {
        const person = await prisma.person.findUnique({
            where: { userAccountId: userId },
            select: { id: true },
        });
        if (!person) return emptyInterventionStats();

        personId = person.id;
        where = { assignees: { some: { personId: person.id } } };
    } else if (role === Role.USER) {
        where = { reportedById: userId };
    } else {
        return emptyInterventionStats();
    }

    const [groups, avgMinutes] = await Promise.all([
        prisma.intervention.groupBy({
            by: ["status"],
            where,
            _count: { _all: true },
        }),
        averageResolutionMinutes({ role, userId, personId }),
    ]);

    const byStatus = {};
    for (const status of Object.values(InterventionStatus)) {
        byStatus[status] = 0;
    }

    let total = 0;
    for (const group of groups) {
        byStatus[group.status] = group._count._all;
        total += group._count._all;
    }

    return {
        total,
        byStatus,
        avgResolutionMinutes: Math.round(avgMinutes),
    };
}

module.exports = {
    getAllInterventions,
    getInterventionById,
    createIntervention,
    updateIntervention,
    planifyIntervention,
    deleteIntervention,
    assignIntervention,
    resolveIntervention,
    getMyAssignedInterventions,
    getMyReportedInterventions,
    pauseIntervention,
    resumeIntervention,
    getPlannedInterventions,
    getInterventionStats,
};
