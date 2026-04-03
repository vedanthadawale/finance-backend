const express = require("express");
const { getDb }        = require("../config/database");
const { authenticate } = require("../middleware/auth");
const { requireMinRole } = require("../middleware/roles");
const { success, badRequest, error } = require("../utils/response");

const router = express.Router();

// All dashboard routes require at least viewer role (just logged in)
router.use(authenticate);

// ── GET /api/dashboard/summary ────────────────────────────────────────────────
/**
 * High-level overview: total income, total expenses, net balance,
 * total transaction count.
 *
 * Query: ?date_from=YYYY-MM-DD  &date_to=YYYY-MM-DD  (optional range filter)
 * Roles: viewer, analyst, admin
 */
router.get("/summary", (req, res) => {
  try {
    const { date_from, date_to } = req.query;
    const { where, params } = buildDateFilter(date_from, date_to);

    const db = getDb();

    const row = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses,
        COUNT(*) AS total_transactions
      FROM transactions
      WHERE is_deleted = 0 ${where}
    `).get(...params);

    return success(res, {
      total_income:       round(row.total_income),
      total_expenses:     round(row.total_expenses),
      net_balance:        round(row.total_income - row.total_expenses),
      total_transactions: row.total_transactions,
      filter: { date_from: date_from || null, date_to: date_to || null },
    });
  } catch (err) {
    console.error("Summary error:", err);
    return error(res, "Failed to generate summary.");
  }
});

// ── GET /api/dashboard/by-category ───────────────────────────────────────────
/**
 * Income and expense totals grouped by category.
 *
 * Query: ?type=income|expense  &date_from=...  &date_to=...
 * Roles: viewer, analyst, admin
 */
router.get("/by-category", (req, res) => {
  try {
    const { type, date_from, date_to } = req.query;
    let { where, params } = buildDateFilter(date_from, date_to);

    if (type) {
      if (!["income", "expense"].includes(type))
        return badRequest(res, "type must be 'income' or 'expense'");
      where += " AND type = ?";
      params.push(type);
    }

    const db = getDb();

    const rows = db.prepare(`
      SELECT
        category,
        type,
        ROUND(SUM(amount), 2) AS total,
        COUNT(*)              AS count
      FROM transactions
      WHERE is_deleted = 0 ${where}
      GROUP BY category, type
      ORDER BY total DESC
    `).all(...params);

    return success(res, { categories: rows });
  } catch (err) {
    console.error("By-category error:", err);
    return error(res, "Failed to generate category breakdown.");
  }
});

// ── GET /api/dashboard/monthly-trends ─────────────────────────────────────────
/**
 * Monthly income vs. expense totals for the given year (or all time).
 *
 * Query: ?year=2024
 * Roles: analyst, admin
 */
router.get("/monthly-trends", requireMinRole("analyst"), (req, res) => {
  try {
    const { year } = req.query;

    let where  = "WHERE is_deleted = 0";
    const params = [];

    if (year) {
      if (isNaN(year) || String(year).length !== 4)
        return badRequest(res, "year must be a 4-digit number e.g. 2024");
      where += " AND strftime('%Y', date) = ?";
      params.push(String(year));
    }

    const db = getDb();

    const rows = db.prepare(`
      SELECT
        strftime('%Y-%m', date)                                             AS month,
        ROUND(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 2)  AS income,
        ROUND(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 2)  AS expenses,
        ROUND(SUM(CASE WHEN type = 'income'  THEN amount ELSE -amount END), 2) AS net
      FROM transactions
      ${where}
      GROUP BY month
      ORDER BY month ASC
    `).all(...params);

    return success(res, { trends: rows });
  } catch (err) {
    console.error("Monthly trends error:", err);
    return error(res, "Failed to generate monthly trends.");
  }
});

// ── GET /api/dashboard/recent ─────────────────────────────────────────────────
/**
 * Most recent N transactions (default 10, max 50).
 *
 * Query: ?limit=10
 * Roles: viewer, analyst, admin
 */
router.get("/recent", (req, res) => {
  try {
    const limit    = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
    const db       = getDb();

    const rows = db.prepare(`
      SELECT t.id, t.amount, t.type, t.category, t.date, t.notes,
             u.name AS created_by
      FROM transactions t
      JOIN users u ON u.id = t.created_by
      WHERE t.is_deleted = 0
      ORDER BY t.date DESC, t.created_at DESC
      LIMIT ?
    `).all(limit);

    return success(res, { recent: rows });
  } catch (err) {
    console.error("Recent error:", err);
    return error(res, "Failed to fetch recent transactions.");
  }
});

// ── GET /api/dashboard/weekly-trends ──────────────────────────────────────────
/**
 * Weekly totals for the last N weeks (default 8).
 * Roles: analyst, admin
 */
router.get("/weekly-trends", requireMinRole("analyst"), (req, res) => {
  try {
    const weeks = Math.min(52, Math.max(1, parseInt(req.query.weeks) || 8));
    const db    = getDb();

    const rows = db.prepare(`
      SELECT
        strftime('%Y-W%W', date)                                            AS week,
        ROUND(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 2)  AS income,
        ROUND(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 2)  AS expenses,
        ROUND(SUM(CASE WHEN type = 'income'  THEN amount ELSE -amount END), 2) AS net
      FROM transactions
      WHERE is_deleted = 0
        AND date >= date('now', ?)
      GROUP BY week
      ORDER BY week ASC
    `).all(`-${weeks * 7} days`);

    return success(res, { trends: rows });
  } catch (err) {
    console.error("Weekly trends error:", err);
    return error(res, "Failed to generate weekly trends.");
  }
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildDateFilter(date_from, date_to) {
  let where  = "";
  const params = [];

  if (date_from) { where += " AND date >= ?"; params.push(date_from); }
  if (date_to)   { where += " AND date <= ?"; params.push(date_to);   }

  return { where, params };
}

const round = (n) => Math.round(n * 100) / 100;

module.exports = router;
