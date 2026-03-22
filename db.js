// db.js — PostgreSQL version (replaces better-sqlite3)
// Uses a connection pool via the 'pg' package
// DATABASE_URL is automatically set by Render when you attach a PostgreSQL database

const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false  // Bypass self-signed cert validation (Render uses self-signed certs)
  },
});

// Helper: run a query with optional params, returns rows array
async function query(text, params) {
  const client = await pool.connect();
  try {
    const res = await client.query(text, params);
    return res.rows;
  } finally {
    client.release();
  }
}

// Helper: get single row (like better-sqlite3's .get())
async function queryOne(text, params) {
  const rows = await query(text, params);
  return rows[0] || null;
}

async function initDB() {
  await query(`
    CREATE TABLE IF NOT EXISTS daily_income (
      id SERIAL PRIMARY KEY,
      date TEXT NOT NULL UNIQUE,
      total_income REAL DEFAULT 0,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS expenditure (
      id SERIAL PRIMARY KEY,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      item_name TEXT NOT NULL,
      quantity REAL DEFAULT 1,
      unit TEXT DEFAULT 'unit',
      unit_price REAL NOT NULL,
      total_amount REAL NOT NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS snack_sales (
      id SERIAL PRIMARY KEY,
      date TEXT NOT NULL,
      snack_name TEXT NOT NULL,
      count INTEGER DEFAULT 0,
      unit_price REAL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(date, snack_name)
    );

    CREATE TABLE IF NOT EXISTS snack_items (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      default_price REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id SERIAL PRIMARY KEY,
      date TEXT NOT NULL,
      recommendation TEXT NOT NULL,
      context TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS indian_calendar_events (
      id SERIAL PRIMARY KEY,
      date TEXT NOT NULL,
      event_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      is_recurring INTEGER DEFAULT 0,
      notes TEXT,
      UNIQUE(date, event_name)
    );
  `);

  // Seed snack items if empty
  const count = await queryOne('SELECT COUNT(*) as c FROM snack_items');
  if (parseInt(count.c) === 0) {
    const items = [
      ['vadapav',      'Vada Pav',      20, 1],
      ['misalpav',     'Misal Pav',     50, 2],
      ['bhaji',        'Bhaji',         7, 3],
      ['ulta_vadapav', 'Pav Vada', 25, 4],
      ['vadarasa',     'Vada Rasa',     50, 5],
      ['paav',         'Plain Paav',     5, 6],
    ];
    for (const [name, display_name, default_price, sort_order] of items) {
      await query(
        'INSERT INTO snack_items (name, display_name, default_price, sort_order) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [name, display_name, default_price, sort_order]
      );
    }
  }

  console.log('✅ PostgreSQL database initialized');
}

module.exports = { query, queryOne, initDB };