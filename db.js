const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'snack_centre.db'));

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

function initDB() {
  db.exec(`
    -- Daily income records
    CREATE TABLE IF NOT EXISTS daily_income (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,  -- YYYY-MM-DD
      total_income REAL DEFAULT 0,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Expenditure/expenses
    CREATE TABLE IF NOT EXISTS expenditure (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,           -- YYYY-MM-DD
      category TEXT NOT NULL,       -- 'vegetable', 'plates', 'oil', 'gas', 'misc', etc.
      item_name TEXT NOT NULL,
      quantity REAL DEFAULT 1,
      unit TEXT DEFAULT 'unit',     -- kg, litre, dozen, unit
      unit_price REAL NOT NULL,
      total_amount REAL NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Snack sales count per day
    CREATE TABLE IF NOT EXISTS snack_sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,           -- YYYY-MM-DD
      snack_name TEXT NOT NULL,
      count INTEGER DEFAULT 0,
      unit_price REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(date, snack_name)
    );

    -- Snack items master list
    CREATE TABLE IF NOT EXISTS snack_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      default_price REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0
    );

    -- AI recommendations log
    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      recommendation TEXT NOT NULL,
      context TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Indian calendar events
    CREATE TABLE IF NOT EXISTS indian_calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,           -- YYYY-MM-DD
      event_name TEXT NOT NULL,
      event_type TEXT NOT NULL,     -- 'upavas', 'festival', 'amavasya', 'chaturthi', 'ekadashi', 'purnima'
      is_recurring INTEGER DEFAULT 0,
      notes TEXT
    );
  `);

  // Seed snack items if empty
  const count = db.prepare('SELECT COUNT(*) as c FROM snack_items').get();
  if (count.c === 0) {
    const insert = db.prepare(`
      INSERT INTO snack_items (name, display_name, default_price, sort_order) VALUES (?, ?, ?, ?)
    `);
    const items = [
      ['vadapav', 'Vada Pav', 15, 1],
      ['misalpav', 'Misal Pav', 60, 2],
      ['bhaji', 'Bhaji', 20, 3],
      ['ulta_vadapav', 'Ulta Vada Pav', 18, 4],
      ['vadarasa', 'Vada Rasa', 25, 5],
      ['paav', 'Plain Paav', 5, 6],
    ];
    items.forEach(item => insert.run(...item));
  }

  console.log('✅ Database initialized');
}

module.exports = { db, initDB };
