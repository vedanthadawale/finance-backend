/**
 * Lightweight validators — no external library needed.
 * Each validator returns null on success or an error string on failure.
 */

const VALID_ROLES       = ["viewer", "analyst", "admin"];
const VALID_STATUSES    = ["active", "inactive"];
const VALID_TX_TYPES    = ["income", "expense"];
const VALID_SORT_FIELDS = ["date", "amount", "category", "type", "created_at"];
const VALID_SORT_DIRS   = ["asc", "desc"];

// ── Helpers ───────────────────────────────────────────────────────────────────

const isValidEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());

const isValidDate = (str) =>
  /^\d{4}-\d{2}-\d{2}$/.test(str) && !isNaN(Date.parse(str));

const isPositiveNumber = (val) =>
  typeof val === "number" && isFinite(val) && val > 0;

// ── Auth validators ───────────────────────────────────────────────────────────

function validateRegister({ name, email, password, role }) {
  const errors = [];

  if (!name || String(name).trim().length < 2)
    errors.push("name must be at least 2 characters");

  if (!email || !isValidEmail(email))
    errors.push("a valid email is required");

  if (!password || password.length < 6)
    errors.push("password must be at least 6 characters");

  if (role && !VALID_ROLES.includes(role))
    errors.push(`role must be one of: ${VALID_ROLES.join(", ")}`);

  return errors.length ? errors : null;
}

function validateLogin({ email, password }) {
  const errors = [];
  if (!email)    errors.push("email is required");
  if (!password) errors.push("password is required");
  return errors.length ? errors : null;
}

// ── User update validators ────────────────────────────────────────────────────

function validateUserUpdate({ name, email, role, status }) {
  const errors = [];

  if (name !== undefined && String(name).trim().length < 2)
    errors.push("name must be at least 2 characters");

  if (email !== undefined && !isValidEmail(email))
    errors.push("a valid email is required");

  if (role !== undefined && !VALID_ROLES.includes(role))
    errors.push(`role must be one of: ${VALID_ROLES.join(", ")}`);

  if (status !== undefined && !VALID_STATUSES.includes(status))
    errors.push(`status must be one of: ${VALID_STATUSES.join(", ")}`);

  return errors.length ? errors : null;
}

// ── Transaction validators ────────────────────────────────────────────────────

function validateTransaction({ amount, type, category, date }) {
  const errors = [];

  if (!isPositiveNumber(amount))
    errors.push("amount must be a positive number");

  if (!type || !VALID_TX_TYPES.includes(type))
    errors.push(`type must be one of: ${VALID_TX_TYPES.join(", ")}`);

  if (!category || String(category).trim().length < 1)
    errors.push("category is required");

  if (!date || !isValidDate(date))
    errors.push("date must be a valid date in YYYY-MM-DD format");

  return errors.length ? errors : null;
}

function validateTransactionUpdate(body) {
  const errors = [];

  if (body.amount !== undefined && !isPositiveNumber(body.amount))
    errors.push("amount must be a positive number");

  if (body.type !== undefined && !VALID_TX_TYPES.includes(body.type))
    errors.push(`type must be one of: ${VALID_TX_TYPES.join(", ")}`);

  if (body.category !== undefined && String(body.category).trim().length < 1)
    errors.push("category cannot be empty");

  if (body.date !== undefined && !isValidDate(body.date))
    errors.push("date must be a valid date in YYYY-MM-DD format");

  return errors.length ? errors : null;
}

// ── Query param validators ────────────────────────────────────────────────────

function validateListQuery({ sort_by, sort_dir, page, limit, type, date_from, date_to }) {
  const errors = [];

  if (sort_by  && !VALID_SORT_FIELDS.includes(sort_by))
    errors.push(`sort_by must be one of: ${VALID_SORT_FIELDS.join(", ")}`);

  if (sort_dir && !VALID_SORT_DIRS.includes(sort_dir))
    errors.push(`sort_dir must be 'asc' or 'desc'`);

  if (page  && (isNaN(page)  || Number(page)  < 1)) errors.push("page must be a positive integer");
  if (limit && (isNaN(limit) || Number(limit) < 1)) errors.push("limit must be a positive integer");

  if (type && !VALID_TX_TYPES.includes(type))
    errors.push(`type filter must be one of: ${VALID_TX_TYPES.join(", ")}`);

  if (date_from && !isValidDate(date_from)) errors.push("date_from must be YYYY-MM-DD");
  if (date_to   && !isValidDate(date_to))   errors.push("date_to must be YYYY-MM-DD");

  if (date_from && date_to && date_from > date_to)
    errors.push("date_from must not be after date_to");

  return errors.length ? errors : null;
}

module.exports = {
  validateRegister,
  validateLogin,
  validateUserUpdate,
  validateTransaction,
  validateTransactionUpdate,
  validateListQuery,
};
