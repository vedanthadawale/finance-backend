const { forbidden } = require("../utils/response");

/**
 * Role hierarchy: viewer < analyst < admin
 *
 * Usage:
 *   router.post("/transactions", authenticate, requireRole("analyst", "admin"), handler)
 *   router.delete("/users/:id",  authenticate, requireRole("admin"), handler)
 */

const ROLE_LEVEL = { viewer: 1, analyst: 2, admin: 3 };

/**
 * requireRole(...allowedRoles)
 * Returns middleware that passes when req.user.role is in allowedRoles.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return forbidden(res, "Authentication required.");
    }

    if (!allowedRoles.includes(req.user.role)) {
      return forbidden(
        res,
        `This action requires one of the following roles: ${allowedRoles.join(", ")}. ` +
          `Your current role is: ${req.user.role}.`
      );
    }

    next();
  };
}

/**
 * requireMinRole(minRole)
 * Passes when the user's role level is >= the required minimum.
 * e.g. requireMinRole("analyst") allows analyst and admin.
 */
function requireMinRole(minRole) {
  const minLevel = ROLE_LEVEL[minRole];
  return (req, res, next) => {
    if (!req.user) return forbidden(res, "Authentication required.");
    if ((ROLE_LEVEL[req.user.role] ?? 0) < minLevel) {
      return forbidden(
        res,
        `This action requires at least the '${minRole}' role. Your role: ${req.user.role}.`
      );
    }
    next();
  };
}

module.exports = { requireRole, requireMinRole };
