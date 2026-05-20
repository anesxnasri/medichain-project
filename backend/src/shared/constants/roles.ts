export const ROLES = {
    NONE: 'NONE',
    SUPER_ADMIN: 'SUPER_ADMIN',
    HOSPITAL_ADMIN: 'HOSPITAL_ADMIN',
    DOCTOR: 'DOCTOR',
    PATIENT: 'PATIENT',
    IOT_DEVICE: 'IOT_DEVICE',
    ASSISTANT: 'ASSISTANT',
    GUEST: 'GUEST',
} as const;

export type UserRole = keyof typeof ROLES;

const validRoles = Object.values(ROLES);

export const normalizeUserRole = (role: any): UserRole => {
    if (validRoles.includes(role)) {
        return role as UserRole;
    }
    return ROLES.GUEST;
};

export const normalizeUser = (userFromBackend: any) => {
    if (!userFromBackend) return null;
    const role = userFromBackend.role;
    if (!validRoles.includes(role)) {
        throw new Error(`Invalid role detected: ${role}`);
    }
    return {
        ...userFromBackend,
        role: role as UserRole
    };
};

export const mapRoleToBlockchainId = (role: string): number => {
    switch (role) {
        case ROLES.SUPER_ADMIN: return 1;
        case ROLES.HOSPITAL_ADMIN: return 2;
        case ROLES.DOCTOR: return 3;
        case ROLES.PATIENT: return 4;
        case ROLES.IOT_DEVICE: return 5;
        case ROLES.ASSISTANT: return 6;
        case ROLES.GUEST: return 7;
        default: return 0;
    }
};
