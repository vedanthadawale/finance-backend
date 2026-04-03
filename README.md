# Finance Data Processing and Access Control Backend

A clean, well-structured REST API backend for a finance dashboard system — built with **Node.js**, **Express**, and **SQLite**.

---

## Tech Stack

| Layer        | Choice              | Reason                                                |
|--------------|---------------------|-------------------------------------------------------|
| Runtime      | Node.js             | Fast, I/O-friendly, widely used for APIs              |
| Framework    | Express             | Minimal, unopinionated, easy to structure             |
| Database     | SQLite (better-sqlite3) | Zero-config, file-based, synchronous driver = no async callback noise |
| Auth         | JWT (jsonwebtoken)  | Stateless, portable, no session store needed          |
| Password     | bcryptjs            | Industry-standard hashing                             |

---

## Project Structure

```
finance-backend/
├── src/
│   ├── app.js                  ← Express app & server entry point
│   ├── config/
│   │   ├── database.js         ← SQLite connection + schema initialisation
│   │   └── seed.js             ← Seed script (test users + sample transactions)
│   ├── middleware/
│   │   ├── auth.js             ← JWT verification, attaches req.user
│   │   └── roles.js            ← Role-based access control (requireRole / requireMinRole)
│   ├── routes/
│   │   ├── auth.js             ← POST /register, /login, GET /me
│   │   ├── users.js            ← Full user CRUD (admin-gated)
│   │   ├── transactions.js     ← Financial records CRUD + filtering + pagination
│   │   └── dashboard.js        ← Aggregated analytics endpoints
│   └── utils/
│       ├── response.js         ← Standardised JSON response helpers
│       └── validators.js       ← Input validation (no external library)
├── .env.example
├── package.json
└── README.md
```

---

## Setup & Running

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env if needed — defaults work fine for local dev
```

### 3. Seed the database

```bash
npm run seed
```

This creates three test users and 15 sample transactions.

### 4. Start the server

```bash
# Development (auto-restart on changes)
npm run dev

# Production
npm start
```

Server runs at **http://localhost:3000**

---

## Default Credentials (after seeding)

| Role    | Email                  | Password      |
|---------|------------------------|---------------|
| Admin   | admin@finance.com      | Admin@123     |
| Analyst | analyst@finance.com    | Analyst@123   |
| Viewer  | viewer@finance.com     | Viewer@123    |

---

## Role Permissions

| Action                           | Viewer | Analyst | Admin |
|----------------------------------|:------:|:-------:|:-----:|
| Log in / view own profile        | ✅     | ✅      | ✅    |
| View transactions (list/detail)  | ✅     | ✅      | ✅    |
| View dashboard summary & recent  | ✅     | ✅      | ✅    |
| View monthly/weekly trends       | ❌     | ✅      | ✅    |
| Create transactions              | ❌     | ✅      | ✅    |
| Edit/delete own transactions     | ❌     | ✅      | ✅    |
| Edit/delete any transaction      | ❌     | ❌      | ✅    |
| Manage all users                 | ❌     | ❌      | ✅    |

---

## API Reference

All authenticated routes require:
```
Authorization: Bearer <token>
```

---

### Auth

#### `POST /api/auth/register`
Register a new user (defaults to `viewer` role).

**Body**
```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "password": "Secret@123",
  "role": "viewer"
}
```

**Response**
```json
{
  "success": true,
  "message": "Account created successfully.",
  "data": {
    "user": { "id": 4, "name": "Jane Doe", "email": "jane@example.com", "role": "viewer", ... },
    "token": "<jwt>"
  }
}
```

---

#### `POST /api/auth/login`
**Body**
```json
{ "email": "admin@finance.com", "password": "Admin@123" }
```

**Response**
```json
{
  "success": true,
  "data": { "user": { ... }, "token": "<jwt>" }
}
```

---

#### `GET /api/auth/me`  *(auth required)*
Returns the currently authenticated user's profile.

---

### Users  *(admin only, except GET own profile)*

| Method   | Endpoint         | Description              |
|----------|------------------|--------------------------|
| `GET`    | `/api/users`     | List all users           |
| `GET`    | `/api/users/:id` | Get user by ID           |
| `POST`   | `/api/users`     | Create a new user        |
| `PATCH`  | `/api/users/:id` | Update user details      |
| `DELETE` | `/api/users/:id` | Delete a user            |

**Query params for `GET /api/users`**

| Param    | Values                   | Description          |
|----------|--------------------------|----------------------|
| `role`   | viewer \| analyst \| admin | Filter by role     |
| `status` | active \| inactive       | Filter by status     |
| `page`   | integer                  | Page number (def: 1) |
| `limit`  | integer                  | Per page (def: 20)   |

**Body for `POST /api/users`**
```json
{
  "name": "Bob",
  "email": "bob@example.com",
  "password": "Pass@123",
  "role": "analyst"
}
```

**Body for `PATCH /api/users/:id`** (all fields optional)
```json
{
  "name": "Bobby",
  "role": "admin",
  "status": "inactive"
}
```

---

### Transactions

| Method   | Endpoint                | Roles           | Description             |
|----------|-------------------------|-----------------|-------------------------|
| `GET`    | `/api/transactions`     | all             | List with filters       |
| `GET`    | `/api/transactions/:id` | all             | Get single transaction  |
| `POST`   | `/api/transactions`     | analyst, admin  | Create transaction      |
| `PATCH`  | `/api/transactions/:id` | analyst, admin  | Update transaction      |
| `DELETE` | `/api/transactions/:id` | analyst, admin  | Soft-delete transaction |

**Query params for `GET /api/transactions`**

| Param       | Values                                        | Default   |
|-------------|-----------------------------------------------|-----------|
| `type`      | income \| expense                             | –         |
| `category`  | string (partial match)                        | –         |
| `date_from` | YYYY-MM-DD                                    | –         |
| `date_to`   | YYYY-MM-DD                                    | –         |
| `sort_by`   | date \| amount \| category \| type            | `date`    |
| `sort_dir`  | asc \| desc                                   | `desc`    |
| `page`      | integer                                       | `1`       |
| `limit`     | integer (max 100)                             | `20`      |

**Body for `POST /api/transactions`**
```json
{
  "amount": 1500.00,
  "type": "income",
  "category": "Freelance",
  "date": "2024-03-15",
  "notes": "Web design project"
}
```

---

### Dashboard

| Method | Endpoint                         | Roles           | Description             |
|--------|----------------------------------|-----------------|-------------------------|
| `GET`  | `/api/dashboard/summary`         | all             | Totals overview         |
| `GET`  | `/api/dashboard/by-category`     | all             | Category breakdown      |
| `GET`  | `/api/dashboard/recent`          | all             | Recent transactions     |
| `GET`  | `/api/dashboard/monthly-trends`  | analyst, admin  | Month-by-month P&L      |
| `GET`  | `/api/dashboard/weekly-trends`   | analyst, admin  | Week-by-week P&L        |

**`GET /api/dashboard/summary`** — optional `?date_from=&date_to=`
```json
{
  "data": {
    "total_income": 15800,
    "total_expenses": 5890,
    "net_balance": 9910,
    "total_transactions": 15
  }
}
```

**`GET /api/dashboard/by-category`** — optional `?type=income|expense&date_from=&date_to=`
```json
{
  "data": {
    "categories": [
      { "category": "Salary", "type": "income", "total": 15000, "count": 3 },
      { "category": "Rent",   "type": "expense", "total": 3600,  "count": 3 }
    ]
  }
}
```

**`GET /api/dashboard/monthly-trends`** — optional `?year=2024`
```json
{
  "data": {
    "trends": [
      { "month": "2024-01", "income": 5800, "expenses": 1750, "net": 4050 },
      { "month": "2024-02", "income": 5600, "expenses": 1830, "net": 3770 }
    ]
  }
}
```

**`GET /api/dashboard/recent`** — optional `?limit=10`

**`GET /api/dashboard/weekly-trends`** — optional `?weeks=8`

---

## Error Response Format

All error responses follow a consistent structure:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    "amount must be a positive number",
    "date must be a valid date in YYYY-MM-DD format"
  ]
}
```

| Status | Meaning                     |
|--------|-----------------------------|
| 400    | Bad request / validation    |
| 401    | Unauthenticated             |
| 403    | Forbidden (wrong role)      |
| 404    | Resource not found          |
| 500    | Internal server error       |

---

## Design Decisions & Assumptions

1. **SQLite over Postgres/MySQL**: For assignment portability — no separate database server required. The schema and query patterns are standard SQL and trivially portable to Postgres.

2. **Synchronous SQLite driver**: `better-sqlite3` uses synchronous I/O which simplifies code (no async/await for DB calls) and is performant for single-process workloads.

3. **Soft deletes for transactions**: Deleted records have `is_deleted = 1` rather than being removed. This preserves the audit trail, which is important for financial data.

4. **Analyst scope restriction**: Analysts can create, edit, and delete only their *own* transactions. Admins have full access over all records.

5. **Role hierarchy**: viewer < analyst < admin. The `requireMinRole` middleware expresses this cleanly — e.g., `requireMinRole("analyst")` allows both analysts and admins.

6. **No external validation library**: Validators are written as plain functions to avoid heavyweight dependencies. They return an array of error strings for easy response inclusion.

7. **JWT with re-fetch on each request**: The auth middleware re-queries the user row on every request. This ensures that deactivated accounts are immediately locked out without waiting for the token to expire.

8. **Last-admin guard**: When updating a user's role, the system checks that at least one admin remains to prevent accidental lockout.

9. **Open registration defaults to viewer**: Anyone can self-register with the `viewer` role. Only admins can create users with elevated roles via `POST /api/users`.

---

## Optional Enhancements Included

- ✅ JWT authentication
- ✅ Pagination on user list and transaction list
- ✅ Category/date/type filtering on transactions
- ✅ Soft delete for transactions
- ✅ Seeder with realistic sample data
- ✅ Health check endpoint (`GET /health`)
- ✅ Consistent API response envelope
- ✅ Guard against deleting/demoting the last admin
