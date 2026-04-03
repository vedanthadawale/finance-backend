require("dotenv").config();

const express = require("express");
const cors    = require("cors");
const morgan  = require("morgan");

const authRoutes        = require("./routes/auth");
const userRoutes        = require("./routes/users");
const transactionRoutes = require("./routes/transactions");
const dashboardRoutes   = require("./routes/dashboard");

const { error: errorResponse } = require("./utils/response");

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Global Middleware ─────────────────────────────────────────────────────────

app.use(cors());
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// ── Routes ────────────────────────────────────────────────────────────────────

app.use("/api/auth",         authRoutes);
app.use("/api/users",        userRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/dashboard",    dashboardRoutes);

// ── Health Check ──────────────────────────────────────────────────────────────

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── 404 Handler ───────────────────────────────────────────────────────────────

app.use((req, res) => {
  errorResponse(res, `Route ${req.method} ${req.path} not found.`, 404);
});

// ── Global Error Handler ──────────────────────────────────────────────────────

app.use((err, req, res, _next) => {
  console.error("Unhandled error:", err);
  errorResponse(res, "An unexpected error occurred.", 500);
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🚀  Finance Backend running on http://localhost:${PORT}`);
  console.log(`📋  Health check: http://localhost:${PORT}/health`);
  console.log(`\nRun 'npm run seed' to populate the database with test data.\n`);
});

module.exports = app; // exported for testing
