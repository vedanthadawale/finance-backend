const express = require("express");
const bcrypt  = require("bcryptjs");
const { getDb }                = require("../config/database");
const { authenticate }         = require("../middleware/auth");
const { requireRole }          = require("../middleware/roles");
const { validateUserUpdate, validateRegister } = require("../utils/validators");
const { success, created, badRequest, notFound, error, forbidden } = require("../utils/response");

const router = express.Router();

// All user management routes require authentication
router.use(authenticate);

// ── GET /api/users ────────────────────────────────────────────────────────────
/**
 * List all users. Admin only.
 * Query: ?role=viewer|analyst|admin  &status=active|inactive  &page=1  &limit=20
 */
router.get("/", requireRole("admin"), (req, res) => {
  try {
    const { role, status, page = 1, limit = 20 } = req.query;

    const pageNum  = Math.max(1, parseInt(page)  || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const offset   = (pageNum - 1) * limitNum;

    let where  = "WHERE 1=1";
    const params = [];

    if (role)   { where += " AND role = ?";   params.push(role);   }
    if (status) { where += " AND status = ?"; params.push(status); }

    const db = getDb();

    const total = db
      .prepare(`SELECT COUNT(*) as count FROM users ${where}`)
      .get(...params).count;

    const users = db
      .prepare(
        `SELECT id, name, email, role, status, created_at, updated_at
         FROM users ${where}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitNum, offset);

    return success(res, {
      users,
      pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    console.error("List users error:", err);
    return error(res, "Failed to fetch users.");
  }
});

// ── GET /api/users/:id ────────────────────────────────────────────────────────
/**
 * Get a single user by ID.
 * Admin can fetch anyone; others can only fetch themselves.
 */
router.get("/:id", (req, res) => {
  const targetId = parseInt(req.params.id);

  if (req.user.role !== "admin" && req.user.id !== targetId) {
    return forbidden(res, "You can only view your own profile.");
  }

  try {
    const db   = getDb();
    const user = db
      .prepare("SELECT id, name, email, role, status, created_at, updated_at FROM users WHERE id = ?")
      .get(targetId);

    if (!user) return notFound(res, "User not found.");
    return success(res, { user });
  } catch (err) {
    console.error("Get user error:", err);
    return error(res, "Failed to fetch user.");
  }
});

// ── POST /api/users ───────────────────────────────────────────────────────────
/**
 * Create a new user. Admin only.
 * Admins can assign any role during creation.
 *
 * Body: { name, email, password, role }
 */
router.post("/", requireRole("admin"), (req, res) => {
  const { name, email, password, role = "viewer" } = req.body;

  const validationErrors = validateRegister({ name, email, password, role });
  if (validationErrors) return badRequest(res, "Validation failed", validationErrors);

  try {
    const db = getDb();

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (existing) return badRequest(res, "An account with this email already exists.");

    const hashed = bcrypt.hashSync(password, 10);
    const result = db
      .prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)")
      .run(name.trim(), email.trim().toLowerCase(), hashed, role);

    const user = db
      .prepare("SELECT id, name, email, role, status, created_at FROM users WHERE id = ?")
      .get(result.lastInsertRowid);

    return created(res, { user }, "User created successfully.");
  } catch (err) {
    console.error("Create user error:", err);
    return error(res, "Failed to create user.");
  }
});

// ── PATCH /api/users/:id ──────────────────────────────────────────────────────
/**
 * Update user details.
 * - Admin can update anyone's name, email, role, status.
 * - A user may update only their own name/email.
 *
 * Body (all optional): { name, email, role, status }
 */
router.patch("/:id", (req, res) => {
  const targetId = parseInt(req.params.id);
  const isAdmin  = req.user.role === "admin";

  if (!isAdmin && req.user.id !== targetId) {
    return forbidden(res, "You can only update your own profile.");
  }

  // Non-admins cannot change role or status
  if (!isAdmin) {
    if (req.body.role !== undefined || req.body.status !== undefined) {
      return forbidden(res, "You are not allowed to change role or status.");
    }
  }

  const validationErrors = validateUserUpdate(req.body);
  if (validationErrors) return badRequest(res, "Validation failed", validationErrors);

  try {
    const db   = getDb();
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);
    if (!user) return notFound(res, "User not found.");

    const updates = {
      name:   req.body.name   ?? user.name,
      email:  req.body.email  ? req.body.email.trim().toLowerCase() : user.email,
      role:   req.body.role   ?? user.role,
      status: req.body.status ?? user.status,
    };

    // Prevent demoting the last admin
    if (user.role === "admin" && updates.role !== "admin") {
      const adminCount = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get().c;
      if (adminCount <= 1) return badRequest(res, "Cannot change the role of the last admin.");
    }

    // Check email uniqueness if changed
    if (updates.email !== user.email) {
      const emailConflict = db.prepare("SELECT id FROM users WHERE email = ? AND id != ?").get(updates.email, targetId);
      if (emailConflict) return badRequest(res, "Email is already in use by another account.");
    }

    db.prepare(`
      UPDATE users
      SET name = ?, email = ?, role = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(updates.name, updates.email, updates.role, updates.status, targetId);

    const updated = db
      .prepare("SELECT id, name, email, role, status, created_at, updated_at FROM users WHERE id = ?")
      .get(targetId);

    return success(res, { user: updated }, "User updated successfully.");
  } catch (err) {
    console.error("Update user error:", err);
    return error(res, "Failed to update user.");
  }
});

// ── DELETE /api/users/:id ─────────────────────────────────────────────────────
/**
 * Delete a user. Admin only.
 * An admin cannot delete their own account.
 */
router.delete("/:id", requireRole("admin"), (req, res) => {
  const targetId = parseInt(req.params.id);

  if (req.user.id === targetId) {
    return badRequest(res, "You cannot delete your own account.");
  }

  try {
    const db   = getDb();
    const user = db.prepare("SELECT id FROM users WHERE id = ?").get(targetId);
    if (!user) return notFound(res, "User not found.");

    db.prepare("DELETE FROM users WHERE id = ?").run(targetId);

    return success(res, null, "User deleted successfully.");
  } catch (err) {
    console.error("Delete user error:", err);
    return error(res, "Failed to delete user.");
  }
});

module.exports = router;
