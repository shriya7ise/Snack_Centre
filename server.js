require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const { db, initDB } = require('./db');
const { getEventsForDate, getEventsForMonth, getUpcomingEvents, ALL_EVENTS } = require('./indianCalendar');
const { generateDailyRecommendation, getPersonalizedInsights } = require('./aiAgent');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Initialize DB
initDB();

// Seed Indian calendar events into DB
const seedCalendarEvents = () => {
  const insert = db.prepare(`
    INSERT OR IGNORE INTO indian_calendar_events (date, event_name, event_type)
    VALUES (?, ?, ?)
  `);
  ALL_EVENTS.forEach(e => insert.run(e.date, e.name, e.type));
};
seedCalendarEvents();

// ─── DASHBOARD SUMMARY ──────────────────────────────────────────────────────

app.get('/api/dashboard', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const firstOfMonth = today.substring(0, 7) + '-01';

  // Today's income
  const todayIncome = db.prepare(
    'SELECT * FROM daily_income WHERE date = ?'
  ).get(today) || { total_income: 0 };

  // Today's sales
  const todaySales = db.prepare(
    'SELECT snack_name, count, unit_price FROM snack_sales WHERE date = ?'
  ).all(today);

  // Today's expenditure
  const todayExpense = db.prepare(
    'SELECT COALESCE(SUM(total_amount), 0) as total FROM expenditure WHERE date = ?'
  ).get(today);

  // Monthly income
  const monthlyIncome = db.prepare(`
    SELECT COALESCE(SUM(total_income), 0) as total FROM daily_income
    WHERE date >= ?
  `).get(firstOfMonth);

  // Monthly expense
  const monthlyExpense = db.prepare(`
    SELECT COALESCE(SUM(total_amount), 0) as total FROM expenditure
    WHERE date >= ?
  `).get(firstOfMonth);

  // Last 7 days chart data
  const weekData = db.prepare(`
    SELECT di.date,
           di.total_income as income,
           COALESCE(SUM(e.total_amount), 0) as expense,
           di.total_income - COALESCE(SUM(e.total_amount), 0) as profit
    FROM daily_income di
    LEFT JOIN expenditure e ON di.date = e.date
    WHERE di.date >= date('now', '-7 days')
    GROUP BY di.date
    ORDER BY di.date ASC
  `).all();

  // Calendar events
  const todayEvents = getEventsForDate(today);
  const upcoming = getUpcomingEvents(7);

  // Latest AI recommendation
  const latestRec = db.prepare(`
    SELECT * FROM ai_recommendations WHERE date = ? ORDER BY created_at DESC LIMIT 1
  `).get(today);

  res.json({
    today,
    todayIncome: todayIncome.total_income,
    todayExpense: todayExpense.total,
    todayProfit: todayIncome.total_income - todayExpense.total,
    todaySales,
    monthlyIncome: monthlyIncome.total,
    monthlyExpense: monthlyExpense.total,
    monthlyProfit: monthlyIncome.total - monthlyExpense.total,
    weekData,
    todayEvents,
    upcomingEvents: upcoming,
    aiRecommendation: latestRec ? JSON.parse(latestRec.recommendation) : null,
  });
});

// ─── INCOME ─────────────────────────────────────────────────────────────────

app.get('/api/income', (req, res) => {
  const { from, to } = req.query;
  const rows = db.prepare(`
    SELECT * FROM daily_income WHERE date BETWEEN ? AND ? ORDER BY date DESC
  `).all(from || '2024-01-01', to || '2099-12-31');
  res.json(rows);
});

app.post('/api/income', (req, res) => {
  const { date, total_income, notes } = req.body;
  const stmt = db.prepare(`
    INSERT INTO daily_income (date, total_income, notes)
    VALUES (?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET total_income = excluded.total_income, notes = excluded.notes
  `);
  stmt.run(date, total_income, notes);
  res.json({ success: true });
});

// ─── EXPENDITURE ────────────────────────────────────────────────────────────

app.get('/api/expenditure', (req, res) => {
  const { from, to, date } = req.query;
  if (date) {
    const rows = db.prepare('SELECT * FROM expenditure WHERE date = ? ORDER BY created_at DESC').all(date);
    return res.json(rows);
  }
  const rows = db.prepare(`
    SELECT * FROM expenditure WHERE date BETWEEN ? AND ? ORDER BY date DESC, created_at DESC
  `).all(from || '2024-01-01', to || '2099-12-31');
  res.json(rows);
});

app.post('/api/expenditure', (req, res) => {
  const { date, category, item_name, quantity, unit, unit_price, total_amount, notes } = req.body;
  const stmt = db.prepare(`
    INSERT INTO expenditure (date, category, item_name, quantity, unit, unit_price, total_amount, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(date, category, item_name, quantity || 1, unit || 'unit', unit_price, total_amount, notes);
  res.json({ success: true });
});

app.delete('/api/expenditure/:id', (req, res) => {
  db.prepare('DELETE FROM expenditure WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ─── SNACK SALES ────────────────────────────────────────────────────────────

app.get('/api/snack-items', (req, res) => {
  const items = db.prepare('SELECT * FROM snack_items WHERE is_active = 1 ORDER BY sort_order').all();
  res.json(items);
});

app.post('/api/snack-items', (req, res) => {
  const { name, display_name, default_price } = req.body;
  db.prepare('INSERT INTO snack_items (name, display_name, default_price) VALUES (?, ?, ?)').run(name, display_name, default_price);
  res.json({ success: true });
});

app.get('/api/snack-sales', (req, res) => {
  const { date, from, to } = req.query;
  if (date) {
    const rows = db.prepare('SELECT * FROM snack_sales WHERE date = ?').all(date);
    return res.json(rows);
  }
  const rows = db.prepare(`
    SELECT date, snack_name, SUM(count) as count
    FROM snack_sales
    WHERE date BETWEEN ? AND ?
    GROUP BY date, snack_name
    ORDER BY date DESC
  `).all(from || '2024-01-01', to || '2099-12-31');
  res.json(rows);
});

// Increment snack count (the +1 button)
app.post('/api/snack-sales/increment', (req, res) => {
  const { date, snack_name, increment = 1, unit_price } = req.body;
  const existing = db.prepare('SELECT * FROM snack_sales WHERE date = ? AND snack_name = ?').get(date, snack_name);

  if (existing) {
    db.prepare('UPDATE snack_sales SET count = count + ? WHERE date = ? AND snack_name = ?').run(increment, date, snack_name);
  } else {
    db.prepare('INSERT INTO snack_sales (date, snack_name, count, unit_price) VALUES (?, ?, ?, ?)').run(date, snack_name, increment, unit_price || 0);
  }

  // Auto-update daily income based on sales
  autoUpdateIncome(date);
  res.json({ success: true });
});

// Set exact count for a snack
app.post('/api/snack-sales/set', (req, res) => {
  const { date, snack_name, count, unit_price } = req.body;
  db.prepare(`
    INSERT INTO snack_sales (date, snack_name, count, unit_price) VALUES (?, ?, ?, ?)
    ON CONFLICT(date, snack_name) DO UPDATE SET count = excluded.count, unit_price = excluded.unit_price
  `).run(date, snack_name, count, unit_price || 0);
  autoUpdateIncome(date);
  res.json({ success: true });
});

function autoUpdateIncome(date) {
  // Calculate income from snack sales if prices are set
  const salesTotal = db.prepare(`
    SELECT COALESCE(SUM(count * unit_price), 0) as total FROM snack_sales WHERE date = ? AND unit_price > 0
  `).get(date);

  if (salesTotal.total > 0) {
    const existing = db.prepare('SELECT * FROM daily_income WHERE date = ?').get(date);
    if (!existing) {
      db.prepare('INSERT INTO daily_income (date, total_income) VALUES (?, ?)').run(date, salesTotal.total);
    }
    // Don't override manual income entries; just ensure record exists
  }
}

// Monthly snack summary table
app.get('/api/snack-sales/monthly', (req, res) => {
  const { year, month } = req.query;
  const prefix = `${year}-${String(month).padStart(2, '0')}`;

  const rows = db.prepare(`
    SELECT date, snack_name, count
    FROM snack_sales
    WHERE date LIKE ?
    ORDER BY date ASC
  `).all(`${prefix}%`);

  // Pivot: { date -> { snack_name -> count } }
  const dates = [...new Set(rows.map(r => r.date))];
  const snacks = [...new Set(rows.map(r => r.snack_name))];
  const pivot = {};
  dates.forEach(d => {
    pivot[d] = {};
    snacks.forEach(s => { pivot[d][s] = 0; });
  });
  rows.forEach(r => { pivot[r.date][r.snack_name] = r.count; });

  res.json({ pivot, dates, snacks });
});

// ─── PROFIT ANALYSIS ────────────────────────────────────────────────────────

app.get('/api/profit', (req, res) => {
  const { from, to, period } = req.query;

  let groupBy = 'di.date';
  let dateFrom = from || new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0];
  let dateTo = to || new Date().toISOString().split('T')[0];

  if (period === 'month') {
    groupBy = "strftime('%Y-%m', di.date)";
  }

  const rows = db.prepare(`
    SELECT ${groupBy} as period,
           SUM(di.total_income) as total_income,
           COALESCE(SUM(e.total_amount), 0) as total_expense,
           SUM(di.total_income) - COALESCE(SUM(e.total_amount), 0) as profit,
           COUNT(DISTINCT di.date) as days
    FROM daily_income di
    LEFT JOIN expenditure e ON di.date = e.date
    WHERE di.date BETWEEN ? AND ?
    GROUP BY ${groupBy}
    ORDER BY ${groupBy} DESC
  `).all(dateFrom, dateTo);

  // Expense breakdown by category
  const categoryBreakdown = db.prepare(`
    SELECT category, SUM(total_amount) as total
    FROM expenditure
    WHERE date BETWEEN ? AND ?
    GROUP BY category
    ORDER BY total DESC
  `).all(dateFrom, dateTo);

  res.json({ rows, categoryBreakdown });
});

// ─── CALENDAR ───────────────────────────────────────────────────────────────

app.get('/api/calendar/events', (req, res) => {
  const { year, month, date } = req.query;
  if (date) return res.json(getEventsForDate(date));
  if (year && month) return res.json(getEventsForMonth(parseInt(year), parseInt(month)));
  res.json(getUpcomingEvents(30));
});

app.get('/api/calendar/upcoming', (req, res) => {
  const days = parseInt(req.query.days) || 7;
  res.json(getUpcomingEvents(days));
});

// ─── AI RECOMMENDATIONS ──────────────────────────────────────────────────────

app.get('/api/ai/recommendation', async (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];

  // Check if we already have today's recommendation
  const existing = db.prepare(
    'SELECT * FROM ai_recommendations WHERE date = ? ORDER BY created_at DESC LIMIT 1'
  ).get(date);

  if (existing && !req.query.force) {
    return res.json({ success: true, data: JSON.parse(existing.recommendation), cached: true });
  }

  const result = await generateDailyRecommendation(date);

  if (result.success) {
    db.prepare('INSERT INTO ai_recommendations (date, recommendation, context) VALUES (?, ?, ?)').run(
      date,
      JSON.stringify(result.data),
      result.raw
    );
  }

  res.json(result);
});

app.get('/api/ai/insights', async (req, res) => {
  const result = await getPersonalizedInsights(req.query.period || 'week');
  res.json(result);
});

// ─── HEALTH CHECK ───────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Daily cron: generate AI recommendation at 6 AM
cron.schedule('0 6 * * *', async () => {
  const today = new Date().toISOString().split('T')[0];
  console.log(`🤖 Generating AI recommendation for ${today}...`);
  const result = await generateDailyRecommendation(today);
  if (result.success) {
    db.prepare('INSERT INTO ai_recommendations (date, recommendation, context) VALUES (?, ?, ?)').run(
      today, JSON.stringify(result.data), result.raw
    );
    console.log('✅ AI recommendation saved');
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});