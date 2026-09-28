// =========================================
// ⚠️ NOT YET WIRED UP
// =========================================
// This utility is prepared for a future permission-based access
// control system (PBAC). Currently, the backend does NOT return a
// `permissions` array in the user object, so `can()` will always
// return false (except for admin via the hardcoded check below).
//
// To enable: 
//   1. Update UserResource to include role permissions
//   2. Load `role.permissions` in AuthController
//   3. Use can(user, 'permission.slug') in the frontend instead of
//      inline role checks
//
// Target: Phase 3 (Post-Demo — when new roles are added)
// =========================================

export function can(user, permission) {
    if (!user || !user.permissions) {
        return false;
    }

    // Super admin / admin have all permissions
    if (user.role === 'super_admin' || user.role === 'admin') {
        return true;
    }

    return Boolean(user.permissions.includes(permission));
}