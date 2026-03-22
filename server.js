require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const cron    = require('node-cron');
const { query, queryOne, initDB }                                            = require('./db');
const { getEventsForDate, getEventsForMonth, getUpcomingEvents, ALL_EVENTS } = require('./indianCalendar');
const { generateDailyRecommendation, getPersonalizedInsights }               = require('./aiAgent');

const app  = express();
const PORT = process.env.PORT || 10000;

app.use(cors());
app.use(express.json());

// ─── INIT ────────────────────────────────────────────────────────────────────

async function bootstrap() {
  await initDB();
  for (const e of ALL_EVENTS) {
    await query(
      'INSERT INTO indian_calendar_events (date, event_name, event_type) VALUES ($1,$2,$3) ON CONFLICT (date, event_name) DO NOTHING',
      [e.date, e.name, e.type]
    );
  }
  console.log('✅ Bootstrap complete');
}
bootstrap().catch(err => { console.error('Bootstrap failed:', err); process.exit(1); });

// ─── DASHBOARD ───────────────────────────────────────────────────────────────

app.get('/api/dashboard', async (req, res) => {
  try {
    const today        = new Date().toISOString().split('T')[0];
    const firstOfMonth = today.substring(0, 7) + '-01';

    const [todayIncome, todaySales, todayExpense, monthlyIncome, monthlyExpense, weekData, latestRec] = await Promise.all([
      queryOne('SELECT * FROM daily_income WHERE date = $1', [today]),
      query('SELECT snack_name, count, unit_price FROM snack_sales WHERE date = $1', [today]),
      queryOne('SELECT COALESCE(SUM(total_amount),0) as total FROM expenditure WHERE date = $1', [today]),
      queryOne('SELECT COALESCE(SUM(total_income),0) as total FROM daily_income WHERE date >= $1', [firstOfMonth]),
      queryOne('SELECT COALESCE(SUM(total_amount),0) as total FROM expenditure WHERE date >= $1', [firstOfMonth]),
      query(`SELECT di.date,
               di.total_income as income,
               COALESCE(SUM(e.total_amount),0) as expense,
               di.total_income - COALESCE(SUM(e.total_amount),0) as profit
             FROM daily_income di
             LEFT JOIN expenditure e ON di.date = e.date
             WHERE di.date >= (CURRENT_DATE - INTERVAL '7 days')::text
             GROUP BY di.date, di.total_income
             ORDER BY di.date ASC`, []),
      queryOne('SELECT * FROM ai_recommendations WHERE date = $1 ORDER BY created_at DESC LIMIT 1', [today]),
    ]);

    const todayEvents = getEventsForDate(today);
    const upcoming    = getUpcomingEvents(7);
    const ti = parseFloat(todayIncome?.total_income) || 0;
    const te = parseFloat(todayExpense?.total)        || 0;
    const mi = parseFloat(monthlyIncome?.total)       || 0;
    const me = parseFloat(monthlyExpense?.total)      || 0;

    res.json({
      today,
      todayIncome: ti, todayExpense: te, todayProfit: ti - te,
      todaySales,
      monthlyIncome: mi, monthlyExpense: me, monthlyProfit: mi - me,
      weekData: weekData.map(r => ({ ...r, income: parseFloat(r.income), expense: parseFloat(r.expense), profit: parseFloat(r.profit) })),
      todayEvents, upcomingEvents: upcoming,
      aiRecommendation: latestRec ? JSON.parse(latestRec.recommendation) : null,
    });
  } catch (err) { console.error(err); res.status(500).json({ error: err.message }); }
});

// ─── INCOME ──────────────────────────────────────────────────────────────────

app.get('/api/income', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM daily_income WHERE date BETWEEN $1 AND $2 ORDER BY date DESC',
      [req.query.from || '2024-01-01', req.query.to || '2099-12-31']);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/income', async (req, res) => {
  try {
    const { date, total_income, notes } = req.body;
    await query('INSERT INTO daily_income (date,total_income,notes) VALUES ($1,$2,$3) ON CONFLICT (date) DO UPDATE SET total_income=EXCLUDED.total_income, notes=EXCLUDED.notes',
      [date, total_income, notes]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── EXPENDITURE ─────────────────────────────────────────────────────────────

app.get('/api/expenditure', async (req, res) => {
  try {
    const { from, to, date } = req.query;
    if (date) {
      return res.json(await query('SELECT * FROM expenditure WHERE date=$1 ORDER BY created_at DESC', [date]));
    }
    res.json(await query('SELECT * FROM expenditure WHERE date BETWEEN $1 AND $2 ORDER BY date DESC, created_at DESC',
      [from || '2024-01-01', to || '2099-12-31']));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/expenditure', async (req, res) => {
  try {
    const { date, category, item_name, quantity, unit, unit_price, total_amount, notes } = req.body;
    await query('INSERT INTO expenditure (date,category,item_name,quantity,unit,unit_price,total_amount,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [date, category, item_name, quantity||1, unit||'unit', unit_price, total_amount, notes]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete('/api/expenditure/:id', async (req, res) => {
  try {
    await query('DELETE FROM expenditure WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── SNACK ITEMS ─────────────────────────────────────────────────────────────

app.get('/api/snack-items', async (req, res) => {
  try {
    res.json(await query('SELECT * FROM snack_items WHERE is_active=1 ORDER BY sort_order'));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/snack-items', async (req, res) => {
  try {
    const { name, display_name, default_price } = req.body;
    await query('INSERT INTO snack_items (name,display_name,default_price) VALUES ($1,$2,$3)', [name, display_name, default_price]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── SNACK SALES ─────────────────────────────────────────────────────────────

app.get('/api/snack-sales', async (req, res) => {
  try {
    const { date, from, to } = req.query;
    if (date) return res.json(await query('SELECT * FROM snack_sales WHERE date=$1', [date]));
    res.json(await query('SELECT date, snack_name, SUM(count) as count FROM snack_sales WHERE date BETWEEN $1 AND $2 GROUP BY date, snack_name ORDER BY date DESC',
      [from || '2024-01-01', to || '2099-12-31']));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/snack-sales/increment', async (req, res) => {
  try {
    const { date, snack_name, increment = 1, unit_price } = req.body;
    await query(`INSERT INTO snack_sales (date,snack_name,count,unit_price) VALUES ($1,$2,$3,$4)
      ON CONFLICT (date,snack_name) DO UPDATE SET count = snack_sales.count + EXCLUDED.count`,
      [date, snack_name, increment, unit_price || 0]);
    await autoUpdateIncome(date);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/snack-sales/set', async (req, res) => {
  try {
    const { date, snack_name, count, unit_price } = req.body;
    await query(`INSERT INTO snack_sales (date,snack_name,count,unit_price) VALUES ($1,$2,$3,$4)
      ON CONFLICT (date,snack_name) DO UPDATE SET count=EXCLUDED.count, unit_price=EXCLUDED.unit_price`,
      [date, snack_name, count, unit_price || 0]);
    await autoUpdateIncome(date);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

async function autoUpdateIncome(date) {
  const row   = await queryOne('SELECT COALESCE(SUM(count*unit_price),0) as total FROM snack_sales WHERE date=$1 AND unit_price>0', [date]);
  const total = parseFloat(row?.total) || 0;
  if (total > 0) {
    await query('INSERT INTO daily_income (date,total_income) VALUES ($1,$2) ON CONFLICT (date) DO UPDATE SET total_income=EXCLUDED.total_income',
      [date, total]);
  }
}

app.get('/api/snack-sales/monthly', async (req, res) => {
  try {
    const { year, month } = req.query;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    const rows   = await query("SELECT date, snack_name, count FROM snack_sales WHERE date LIKE $1 ORDER BY date ASC", [`${prefix}%`]);
    const dates  = [...new Set(rows.map(r => r.date))];
    const snacks = [...new Set(rows.map(r => r.snack_name))];
    const pivot  = {};
    dates.forEach(d => { pivot[d] = {}; snacks.forEach(s => { pivot[d][s] = 0; }); });
    rows.forEach(r => { pivot[r.date][r.snack_name] = r.count; });
    res.json({ pivot, dates, snacks });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── VOICE: SALES (Groq) ─────────────────────────────────────────────────────

app.post('/api/voice/parse', async (req, res) => {
  const { transcript } = req.body;
  if (!transcript) return res.status(400).json({ success: false, orders: [] });
  try {
    const snackItems = await query('SELECT name, display_name, default_price FROM snack_items WHERE is_active=1 ORDER BY sort_order');
    const snackList  = snackItems.map(s => `  - snack_name="${s.name}" | display="${s.display_name}" | price=Rs.${s.default_price}`).join('\n');
    const prompt = `You are a voice order parser for a snack stall in Maharashtra, India.
Customer said: "${transcript}"

Available snacks (use EXACT snack_name from this list):
${snackList}

Marathi/Roman word mappings:
- vadapav/vada pav/vada/vadapav = vadapav
- misal/misalpav/misal pav = misalpav
- bhaji = bhaji
- ulta vada/ulta vadapav/ulta_vadapav = ulta_vadapav
- vada rasa/vadarasa = vadarasa
- paav/pav = paav

Numbers: ek=1, don=2, teen=3, char=4, paach=5, saha=6, saat=7, aath=8, nau=9, daha=10, pandhra=15, vees=20
Marathi: एक=1, दोन=2, तीन=3, चार=4, पाच=5, सहा=6, सात=7, आठ=8, नऊ=9, दहा=10
If no number mentioned assume count=1.

Return ONLY raw JSON no explanation:
{"orders":[{"snack_name":"<exact name from menu above>","display_name":"<display>","count":<integer>,"unit_price":<price>}]}
If nothing matches return: {"orders":[]}`;

    const gr = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({ model: 'llama-3.1-8b-instant', max_tokens: 300, temperature: 0, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!gr.ok) return res.json({ success: false, orders: [] });
    const raw   = (await gr.json()).choices?.[0]?.message?.content?.trim() || '{}';
    const clean = raw.replace(/\`\`\`json|\`\`\`/g, '').trim();
    const si = clean.indexOf('{'), ei = clean.lastIndexOf('}');
    const parsed = JSON.parse(si !== -1 ? clean.slice(si, ei+1) : clean);
    const validOrders = (parsed.orders || []).filter(o => o.snack_name && o.count > 0).map(o => {
      let item = snackItems.find(i => i.name === o.snack_name);
      if (!item) item = snackItems.find(i => i.name.includes(o.snack_name) || o.snack_name.includes(i.name));
      if (!item) item = snackItems.find(i => i.display_name.toLowerCase().includes(o.snack_name.toLowerCase()));
      return item ? { snack_name: item.name, display_name: item.display_name, count: Math.round(Number(o.count)), unit_price: item.default_price } : null;
    }).filter(Boolean);
    console.log('Voice transcript:', transcript, '→ orders:', JSON.stringify(validOrders));
    res.json({ success: true, orders: validOrders, transcript });
  } catch (err) { res.json({ success: false, error: err.message, orders: [] }); }
});

// ─── VOICE: EXPENSE (Groq) ───────────────────────────────────────────────────

app.post('/api/voice/parse-expense', async (req, res) => {
  const { transcript } = req.body;
  if (!transcript) return res.status(400).json({ success: false });
  const prompt = `Expense parser for Maharashtra snack stall. Owner said: "${transcript}"
Categories: vegetable(batata/potato,kanda/onion,tomato...), oil(tel,oil...), spices(masala,haldi...), plates, gas(cylinder,LPG), flour(atta,maida), paav(bread), packaging, labour, misc
Units: kilo/kg→kg, litre→litre, dozen→dozen, piece→unit, cylinder→cylinder
Numbers: एक=1,दोन=2,तीन=3,पाच=5,दहा=10,वीस=20,तीस=30 / ek=1,don=2,teen=3,paach=5,daha=10,vees=20,tees=30
Item name in English. If total given→total_amount=given,unit_price=total/qty. If per-unit→unit_price=given,total=qty*price.
Return ONLY JSON: {"category":"<id>","item_name":"<English>","quantity":<n>,"unit":"<unit>","unit_price":<n>,"total_amount":<n>,"notes":""}`;
  try {
    const gr = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({ model: 'llama-3.1-8b-instant', max_tokens: 300, temperature: 0, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!gr.ok) return res.json({ success: false });
    const raw   = (await gr.json()).choices?.[0]?.message?.content?.trim() || '{}';
    const clean = raw.replace(/```json|```/g, '').trim();
    const s = clean.indexOf('{'), e = clean.lastIndexOf('}');
    const p = JSON.parse(s !== -1 ? clean.slice(s, e+1) : clean);
    p.quantity = parseFloat(p.quantity)||1; p.unit_price = parseFloat(p.unit_price)||0; p.total_amount = parseFloat(p.total_amount)||0;
    if (p.total_amount > 0 && p.unit_price === 0) p.unit_price   = parseFloat((p.total_amount/p.quantity).toFixed(2));
    if (p.unit_price > 0  && p.total_amount === 0) p.total_amount = parseFloat((p.unit_price*p.quantity).toFixed(2));
    res.json({ success: true, expense: p, transcript });
  } catch (err) { res.json({ success: false, error: err.message }); }
});

// ─── PROFIT ──────────────────────────────────────────────────────────────────

app.get('/api/profit', async (req, res) => {
  try {
    const { from, to, period } = req.query;
    const dateFrom   = from || new Date(Date.now() - 30*86400000).toISOString().split('T')[0];
    const dateTo     = to   || new Date().toISOString().split('T')[0];
    const groupExpr  = period === 'month' ? "TO_CHAR(di.date::date,'YYYY-MM')" : 'di.date';
    const [rows, categoryBreakdown] = await Promise.all([
      query(`SELECT ${groupExpr} as period, SUM(di.total_income) as total_income,
               COALESCE(SUM(e.total_amount),0) as total_expense,
               SUM(di.total_income)-COALESCE(SUM(e.total_amount),0) as profit,
               COUNT(DISTINCT di.date) as days
             FROM daily_income di LEFT JOIN expenditure e ON di.date=e.date
             WHERE di.date BETWEEN $1 AND $2 GROUP BY ${groupExpr} ORDER BY ${groupExpr} DESC`,
        [dateFrom, dateTo]),
      query('SELECT category, SUM(total_amount) as total FROM expenditure WHERE date BETWEEN $1 AND $2 GROUP BY category ORDER BY total DESC',
        [dateFrom, dateTo]),
    ]);
    res.json({ rows, categoryBreakdown });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/fix-prices', async (req, res) => {
  try {
    await query("UPDATE snack_items SET default_price=20 WHERE name='vadapav'");
    await query("UPDATE snack_items SET default_price=50 WHERE name='misalpav'");
    await query("UPDATE snack_items SET default_price=7  WHERE name='bhaji'");
    await query("UPDATE snack_items SET default_price=25 WHERE name='ulta_vadapav'");
    await query("UPDATE snack_items SET default_price=50 WHERE name='vadarasa'");
    await query("UPDATE snack_items SET default_price=5  WHERE name='paav'");
    res.json({ success: true, message: 'Prices updated!' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── CALENDAR ────────────────────────────────────────────────────────────────

app.get('/api/calendar/events', (req, res) => {
  const { year, month, date } = req.query;
  if (date) return res.json(getEventsForDate(date));
  if (year && month) return res.json(getEventsForMonth(parseInt(year), parseInt(month)));
  res.json(getUpcomingEvents(30));
});

app.get('/api/calendar/upcoming', (req, res) => {
  res.json(getUpcomingEvents(parseInt(req.query.days) || 7));
});

// ─── AI ──────────────────────────────────────────────────────────────────────

app.get('/api/ai/recommendation', async (req, res) => {
  try {
    const date     = req.query.date || new Date().toISOString().split('T')[0];
    const existing = await queryOne('SELECT * FROM ai_recommendations WHERE date=$1 ORDER BY created_at DESC LIMIT 1', [date]);
    if (existing && !req.query.force) return res.json({ success: true, data: JSON.parse(existing.recommendation), cached: true });
    const result = await generateDailyRecommendation(date);
    if (result.success) await query('INSERT INTO ai_recommendations (date,recommendation,context) VALUES ($1,$2,$3)', [date, JSON.stringify(result.data), result.raw]);
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/ai/insights', async (req, res) => {
  try { res.json(await getPersonalizedInsights(req.query.period || 'week')); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── HEALTH ──────────────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => res.json({ status: 'ok', db: 'postgresql', time: new Date().toISOString() }));

// Daily AI recommendation at 6 AM
cron.schedule('0 6 * * *', async () => {
  const today = new Date().toISOString().split('T')[0];
  const result = await generateDailyRecommendation(today);
  if (result.success) await query('INSERT INTO ai_recommendations (date,recommendation,context) VALUES ($1,$2,$3)', [today, JSON.stringify(result.data), result.raw]);
});

// ─── KEEP ALIVE (every 14 min so Render free tier never sleeps) ──────────────
const SELF_URL = process.env.RENDER_EXTERNAL_URL || null;
if (SELF_URL) {
  cron.schedule('*/14 * * * *', async () => {
    try {
      await fetch(`${SELF_URL}/api/health`);
      console.log('💓 Keep-alive ping sent');
    } catch (e) {
      console.log('Keep-alive ping failed:', e.message);
    }
  });
  console.log(`💓 Keep-alive enabled → ${SELF_URL}/api/health`);
}

app.listen(PORT, () => {
  console.log(`🚀 Server on port ${PORT} | DB: PostgreSQL | Voice: Groq`);
});