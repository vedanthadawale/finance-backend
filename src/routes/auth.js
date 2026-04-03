const express  = require("express");
const bcrypt   = require("bcryptjs");
const jwt      = require("jsonwebtoken");
const { getDb }                              = require("../config/database");
const { validateRegister, validateLogin }    = require("../utils/validators");
const { success, created, badRequest, unauthorized, error } = require("../utils/response");

const router = express.Router();

// ── POST /api/auth/register ───────────────────────────────────────────────────
/**
 * Register a new user.
 * Only admins may set a role other than 'viewer'; open registration defaults to viewer.
 *
 * Body: { name, email, password, role? }
 */
router.post("/register", (req, res) => {
  const { name, email, password, role = "viewer" } = req.body;

  const validationErrors = validateRegister({ name, email, password, role });
  if (validationErrors) return badRequest(res, "Validation failed", validationErrors);

  try {
    const db = getDb();

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (existing) return badRequest(res, "An account with this email already exists.");

    const hashed = bcrypt.hashSync(password, 10);

    const stmt = db.prepare(`
      INSERT INTO users (name, email, password, role)
      VALUES (?, ?, ?, ?)
    `);

    const result = stmt.run(name.trim(), email.trim().toLowerCase(), hashed, role);

    const user = db
      .prepare("SELECT id, name, email, role, status, created_at FROM users WHERE id = ?")
      .get(result.lastInsertRowid);

    const token = generateToken(user);

    return created(res, { user, token }, "Account created successfully.");
  } catch (err) {
    console.error("Register error:", err);
    return error(res, "Failed to create account.");
  }
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────
/**
 * Log in with email + password.
 * Returns a JWT on success.
 *
 * Body: { email, password }
 */
router.post("/login", (req, res) => {
  const { email, password } = req.body;

  const validationErrors = validateLogin({ email, password });
  if (validationErrors) return badRequest(res, "Validation failed", validationErrors);

  try {
    const db   = getDb();
    const user = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(String(email).trim().toLowerCase());

    if (!user || !bcrypt.compareSync(password, user.password)) {
      return unauthorized(res, "Invalid email or password.");
    }

    if (user.status === "inactive") {
      return unauthorized(res, "Your account has been deactivated. Contact an administrator.");
    }

    const token = generateToken(user);

    const { password: _pw, ...safeUser } = user;
    return success(res, { user: safeUser, token }, "Logged in successfully.");
  } catch (err) {
    console.error("Login error:", err);
    return error(res, "Login failed.");
  }
});

// ── POST /api/auth/me ─────────────────────────────────────────────────────────
const { authenticate } = require("../middleware/auth");

router.get("/me", authenticate, (req, res) => {
  return success(res, { user: req.user });
});

// ── Helper ────────────────────────────────────────────────────────────────────

function generateToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

module.exports = router;
