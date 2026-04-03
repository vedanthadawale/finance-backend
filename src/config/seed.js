/**
 * seed.js — Populates the DB with an admin user and sample transactions.
 * Run once: node src/config/seed.js
 */

require("dotenv").config();
const bcrypt = require("bcryptjs");
const { getDb } = require("./database");

const db = getDb();

// ── Seed users ────────────────────────────────────────────────────────────────
const users = [
  { name: "Super Admin",   email: "admin@finance.com",   password: "Admin@123",   role: "admin"   },
  { name: "Alice Analyst", email: "analyst@finance.com", password: "Analyst@123", role: "analyst" },
  { name: "Victor Viewer", email: "viewer@finance.com",  password: "Viewer@123",  role: "viewer"  },
];

const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (name, email, password, role)
  VALUES (@name, @email, @password, @role)
`);

for (const u of users) {
  const hashed = bcrypt.hashSync(u.password, 10);
  insertUser.run({ ...u, password: hashed });
}

// Find the admin's id to attach transactions to
const admin = db.prepare("SELECT id FROM users WHERE email = ?").get("admin@finance.com");

// ── Seed transactions ─────────────────────────────────────────────────────────
const transactions = [
  { amount: 5000,  type: "income",  category: "Salary",       date: "2024-01-05", notes: "January salary"        },
  { amount: 1200,  type: "expense", category: "Rent",         date: "2024-01-10", notes: "Office rent"            },
  { amount: 350,   type: "expense", category: "Utilities",    date: "2024-01-12", notes: "Electricity & internet" },
  { amount: 800,   type: "income",  category: "Freelance",    date: "2024-01-18", notes: "Consulting project"     },
  { amount: 200,   type: "expense", category: "Supplies",     date: "2024-01-22", notes: "Office supplies"        },
  { amount: 5000,  type: "income",  category: "Salary",       date: "2024-02-05", notes: "February salary"        },
  { amount: 1200,  type: "expense", category: "Rent",         date: "2024-02-10", notes: "Office rent"            },
  { amount: 600,   type: "income",  category: "Freelance",    date: "2024-02-15", notes: "Side project"           },
  { amount: 450,   type: "expense", category: "Software",     date: "2024-02-20", notes: "SaaS subscriptions"     },
  { amount: 180,   type: "expense", category: "Utilities",    date: "2024-02-25", notes: "Internet bill"          },
  { amount: 5000,  type: "income",  category: "Salary",       date: "2024-03-05", notes: "March salary"           },
  { amount: 1200,  type: "expense", category: "Rent",         date: "2024-03-10", notes: "Office rent"            },
  { amount: 900,   type: "income",  category: "Freelance",    date: "2024-03-14", notes: "Consulting"             },
  { amount: 310,   type: "expense", category: "Utilities",    date: "2024-03-18", notes: "Utilities"              },
  { amount: 250,   type: "expense", category: "Supplies",     date: "2024-03-25", notes: "Stationery"             },
];

const insertTx = db.prepare(`
  INSERT OR IGNORE INTO transactions (amount, type, category, date, notes, created_by)
  VALUES (@amount, @type, @category, @date, @notes, @created_by)
`);

for (const tx of transactions) {
  insertTx.run({ ...tx, created_by: admin.id });
}

console.log("✅  Database seeded successfully.");
console.log("\nDefault credentials:");
console.log("  Admin   → admin@finance.com    / Admin@123");
console.log("  Analyst → analyst@finance.com  / Analyst@123");
console.log("  Viewer  → viewer@finance.com   / Viewer@123");
