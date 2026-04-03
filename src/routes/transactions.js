const express = require("express");
const { getDb }        = require("../config/database");
const { authenticate } = require("../middleware/auth");
const { requireMinRole, requireRole } = require("../middleware/roles");
const {
  validateTransaction,
  validateTransactionUpdate,
  validateListQuery,
} = require("../utils/validators");
const { success, created, badRequest, notFound, forbidden, error } = require("../utils/response");

const router = express.Router();

// All transaction routes require at minimum a logged-in user
router.use(authenticate);

// ── GET /api/transactions ─────────────────────────────────────────────────────
/**
 * List financial records with optional filters, sorting, and pagination.
 *
 * Query params (all optional):
 *   type        income | expense
 *   category    free text (partial match)
 *   date_from   YYYY-MM-DD
 *   date_to     YYYY-MM-DD
 *   sort_by     date | amount | category | type | created_at  (default: date)
 *   sort_dir    asc | desc  (default: desc)
 *   page        (default: 1)
 *   limit       (default: 20, max: 100)
 *
 * Roles: viewer, analyst, admin
 */
router.get("/", (req, res) => {
  const { type, category, date_from, date_to, sort_by = "date", sort_dir = "desc", page = 1, limit = 20 } = req.query;

  const validationErrors = validateListQuery({ sort_by, sort_dir, page, limit, type, date_from, date_to });
  if (validationErrors) return badRequest(res, "Invalid query parameters", validationErrors);

  try {
    const db       = getDb();
    const pageNum  = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const offset   = (pageNum - 1) * limitNum;

    let where  = "WHERE t.is_deleted = 0";
    const params = [];

    if (type)      { where += " AND t.type = ?";           params.push(type);      }
    if (category)  { where += " AND t.category LIKE ?";    params.push(`%${category}%`); }
    if (date_from) { where += " AND t.date >= ?";          params.push(date_from); }
    if (date_to)   { where += " AND t.date <= ?";          params.push(date_to);   }

    // Whitelist-validated above — safe to interpolate
    const orderClause = `ORDER BY t.${sort_by} ${sort_dir.toUpperCase()}`;

    const total = db
      .prepare(`SELECT COUNT(*) as count FROM transactions t ${where}`)
      .get(...params).count;

    const transactions = db
      .prepare(
        `SELECT t.id, t.amount, t.type, t.category, t.date, t.notes,
                t.created_at, t.updated_at,
                u.id as created_by_id, u.name as created_by_name
         FROM transactions t
         JOIN users u ON u.id = t.created_by
         ${where}
         ${orderClause}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitNum, offset);

    return success(res, {
      transactions,
      pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    console.error("List transactions error:", err);
    return error(res, "Failed to fetch transactions.");
  }
});

// ── GET /api/transactions/:id ─────────────────────────────────────────────────
/**
 * Fetch a single transaction by ID.
 * Roles: viewer, analyst, admin
 */
router.get("/:id", (req, res) => {
  try {
    const db = getDb();
    const tx = db
      .prepare(
        `SELECT t.*, u.name as created_by_name
         FROM transactions t
         JOIN users u ON u.id = t.created_by
         WHERE t.id = ? AND t.is_deleted = 0`
      )
      .get(parseInt(req.params.id));

    if (!tx) return notFound(res, "Transaction not found.");
    return success(res, { transaction: tx });
  } catch (err) {
    console.error("Get transaction error:", err);
    return error(res, "Failed to fetch transaction.");
  }
});

// ── POST /api/transactions ────────────────────────────────────────────────────
/**
 * Create a new financial record.
 * Roles: analyst, admin
 *
 * Body: { amount, type, category, date, notes? }
 */
router.post("/", requireMinRole("analyst"), (req, res) => {
  const { amount, type, category, date, notes } = req.body;

  const validationErrors = validateTransaction({ amount, type, category, date });
  if (validationErrors) return badRequest(res, "Validation failed", validationErrors);

  try {
    const db     = getDb();
    const result = db
      .prepare(
        `INSERT INTO transactions (amount, type, category, date, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(amount, type, category.trim(), date, notes?.trim() || null, req.user.id);

    const tx = db
      .prepare("SELECT * FROM transactions WHERE id = ?")
      .get(result.lastInsertRowid);

    return created(res, { transaction: tx }, "Transaction created successfully.");
  } catch (err) {
    console.error("Create transaction error:", err);
    return error(res, "Failed to create transaction.");
  }
});

// ── PATCH /api/transactions/:id ───────────────────────────────────────────────
/**
 * Update a transaction.
 * Roles: admin (any record), analyst (only their own records)
 *
 * Body (all optional): { amount, type, category, date, notes }
 */
router.patch("/:id", requireMinRole("analyst"), (req, res) => {
  const validationErrors = validateTransactionUpdate(req.body);
  if (validationErrors) return badRequest(res, "Validation failed", validationErrors);

  try {
    const db = getDb();
    const tx = db
      .prepare("SELECT * FROM transactions WHERE id = ? AND is_deleted = 0")
      .get(parseInt(req.params.id));

    if (!tx) return notFound(res, "Transaction not found.");

    // Analysts can only edit their own transactions
    if (req.user.role === "analyst" && tx.created_by !== req.user.id) {
      return forbidden(res, "Analysts can only update their own transactions.");
    }

    const updates = {
      amount:   req.body.amount   ?? tx.amount,
      type:     req.body.type     ?? tx.type,
      category: req.body.category ? req.body.category.trim() : tx.category,
      date:     req.body.date     ?? tx.date,
      notes:    req.body.notes !== undefined ? (req.body.notes?.trim() || null) : tx.notes,
    };

    db.prepare(`
      UPDATE transactions
      SET amount = ?, type = ?, category = ?, date = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(updates.amount, updates.type, updates.category, updates.date, updates.notes, tx.id);

    const updated = db.prepare("SELECT * FROM transactions WHERE id = ?").get(tx.id);
    return success(res, { transaction: updated }, "Transaction updated successfully.");
  } catch (err) {
    console.error("Update transaction error:", err);
    return error(res, "Failed to update transaction.");
  }
});

// ── DELETE /api/transactions/:id ──────────────────────────────────────────────
/**
 * Soft-delete a transaction.
 * Roles: admin (any), analyst (own only)
 */
router.delete("/:id", requireMinRole("analyst"), (req, res) => {
  try {
    const db = getDb();
    const tx = db
      .prepare("SELECT * FROM transactions WHERE id = ? AND is_deleted = 0")
      .get(parseInt(req.params.id));

    if (!tx) return notFound(res, "Transaction not found.");

    if (req.user.role === "analyst" && tx.created_by !== req.user.id) {
      return forbidden(res, "Analysts can only delete their own transactions.");
    }

    db.prepare(
      "UPDATE transactions SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?"
    ).run(tx.id);

    return success(res, null, "Transaction deleted successfully.");
  } catch (err) {
    console.error("Delete transaction error:", err);
    return error(res, "Failed to delete transaction.");
  }
});

module.exports = router;
