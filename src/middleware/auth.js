const jwt = require("jsonwebtoken");
const { getDb } = require("../config/database");
const { unauthorized } = require("../utils/response");

/**
 * authenticate — Verifies the Bearer JWT in the Authorization header.
 * On success, attaches `req.user` (id, name, email, role, status).
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return unauthorized(res, "No token provided. Please log in.");
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Re-fetch user so we always have the latest role / status
    const db   = getDb();
    const user = db
      .prepare("SELECT id, name, email, role, status FROM users WHERE id = ?")
      .get(decoded.id);

    if (!user) {
      return unauthorized(res, "User no longer exists.");
    }

    if (user.status === "inactive") {
      return unauthorized(res, "Your account has been deactivated. Contact an administrator.");
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return unauthorized(res, "Token has expired. Please log in again.");
    }
    return unauthorized(res, "Invalid token.");
  }
}

module.exports = { authenticate };
