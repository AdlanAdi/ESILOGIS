// Explicit column lists for relations that are returned to API clients.
//
// Both `Person` and `UserAccount` carry a `passwordHash` column. A plain
// `include: { person: true }` therefore serializes the hash into the response.
// Keep these lists in one place so adding a field is a deliberate choice and a
// hash can never leak back in through a new query.

const PERSON_SAFE_SELECT = {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    phoneNumber: true,
    departmentId: true,
    userAccountId: true,
    isTechnician: true,
    isRetired: true,
    retiredAt: true,
    createdAt: true,
    updatedAt: true,
};

const USER_ACCOUNT_SAFE_SELECT = {
    id: true,
    email: true,
    role: true,
    firstName: true,
    lastName: true,
    isBlocked: true,
    blockedAt: true,
    createdAt: true,
    updatedAt: true,
};

module.exports = {
    PERSON_SAFE_SELECT,
    USER_ACCOUNT_SAFE_SELECT,
};
