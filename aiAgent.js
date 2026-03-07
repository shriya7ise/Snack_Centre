// aiAgent.js — uses Groq (free) + PostgreSQL via query/queryOne helpers

const { query, queryOne } = require('./db');
const { getEventsForDate, getUpcomingEvents, isUpavasDay } = require('./indianCalendar');

async function callGroq(prompt, maxTokens = 800) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: 'llama-3.3-70b-versatile', max_tokens: maxTokens, temperature: 0.3, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!res.ok) throw new Error(`Groq error ${res.status}: ${await res.text()}`);
  return (await res.json()).choices?.[0]?.message?.content?.trim() || '';
}

function parseJSON(text) {
  const clean = text.replace(/```json|```/g, '').trim();
  const s = clean.indexOf('{'), e = clean.lastIndexOf('}');
  return JSON.parse(s !== -1 && e !== -1 ? clean.slice(s, e+1) : clean);
}

async function generateDailyRecommendation(targetDate) {
  try {
    const todayEvents    = getEventsForDate(targetDate);
    const upcomingEvents = getUpcomingEvents(3);
    const isUpavas       = isUpavasDay(targetDate);
    const historicalData = await getHistoricalContext(targetDate, todayEvents);

    const [recentSales, recentProfits, topSnacks] = await Promise.all([
      query(`SELECT ss.date, ss.snack_name, ss.count, ss.unit_price, di.total_income
             FROM snack_sales ss LEFT JOIN daily_income di ON ss.date=di.date
             WHERE ss.date >= ($1::date - INTERVAL '30 days')::text ORDER BY ss.date DESC`, [targetDate]),
      query(`SELECT di.date, di.total_income, COALESCE(SUM(e.total_amount),0) as total_expense,
               di.total_income - COALESCE(SUM(e.total_amount),0) as profit
             FROM daily_income di LEFT JOIN expenditure e ON di.date=e.date
             WHERE di.date >= ($1::date - INTERVAL '7 days')::text
             GROUP BY di.date, di.total_income ORDER BY di.date DESC`, [targetDate]),
      query('SELECT snack_name, SUM(count) as total_sold FROM snack_sales GROUP BY snack_name ORDER BY total_sold DESC LIMIT 5'),
    ]);

    const prompt = `You are an AI business advisor for a small snack centre in Maharashtra, India. Sells: Vada Pav, Misal Pav, Bhaji, Ulta Vada Pav, Vada Rasa, Paav.

Today: ${targetDate} (${new Date(targetDate+'T00:00:00').toLocaleDateString('en-IN',{weekday:'long'})})
Events today: ${todayEvents.length > 0 ? todayEvents.map(e=>`${e.name}(${e.type})`).join(', ') : 'Regular day'}
Upcoming: ${upcomingEvents.map(u=>`${u.date}: ${u.events.map(e=>e.name).join(',')}`).join(' | ') || 'None'}
Historical: ${historicalData || 'Limited data'}
Sales last 30d: ${recentSales.length > 0 ? summarizeSales(recentSales) : 'None yet'}
Profits last 7d: ${recentProfits.map(r=>`${r.date}: ₹${r.total_income} income, ₹${Math.round(r.profit)} profit`).join(' | ') || 'None yet'}
Top snacks: ${topSnacks.map(s=>`${s.snack_name}:${s.total_sold}`).join(', ') || 'None yet'}

Give concise practical advice. Return ONLY raw JSON:
{"preparation":"...","businessTip":"...","alert":"...","overallOutlook":"good or average or low"}`;

    const text = await callGroq(prompt, 800);
    try {
      return { success: true, data: parseJSON(text), raw: text };
    } catch {
      return { success: true, data: { preparation: text, businessTip: '', alert: todayEvents.length > 0 ? `Today: ${todayEvents.map(e=>e.name).join(', ')}` : '', overallOutlook: isUpavas ? 'average' : 'good' }, raw: text };
    }
  } catch (err) {
    console.error('AI recommendation error:', err.message);
    return { success: false, error: err.message };
  }
}

async function getPersonalizedInsights(period = 'week') {
  try {
    const days = period === 'week' ? 7 : 30;
    const salesData = await query(`
      SELECT ss.date, ss.snack_name, ss.count, di.total_income, COALESCE(SUM(e.total_amount),0) as expense
      FROM snack_sales ss
      LEFT JOIN daily_income di ON ss.date=di.date
      LEFT JOIN expenditure e ON ss.date=e.date
      WHERE ss.date >= (CURRENT_DATE - INTERVAL '${days} days')::text
      GROUP BY ss.date, ss.snack_name, ss.count, di.total_income
      ORDER BY ss.date DESC
    `);

    if (salesData.length === 0) return { success: true, data: { insight: 'Start adding sales data to get personalized insights!' } };

    const prompt = `Business advisor for Maharashtra snack stall. Analyze this ${period} data and give 3 actionable insights:
Data: ${JSON.stringify(salesData.slice(0, 50))}
Return ONLY raw JSON: {"insights":["tip1","tip2","tip3"],"topPerformer":"snack name","suggestion":"one new idea"}`;

    const text = await callGroq(prompt, 600);
    try { return { success: true, data: parseJSON(text) }; }
    catch { return { success: true, data: { insight: text } }; }
  } catch (err) {
    console.error('AI insights error:', err.message);
    return { success: false, error: err.message };
  }
}

function summarizeSales(sales) {
  const bySnack = {};
  sales.forEach(s => { bySnack[s.snack_name] = (bySnack[s.snack_name] || 0) + s.count; });
  return Object.entries(bySnack).map(([n,c]) => `${n}:${c}`).join(', ');
}

async function getHistoricalContext(targetDate, todayEvents) {
  if (todayEvents.length === 0) return null;
  const contexts = [];
  for (const event of todayEvents) {
    const rows = await query(`
      SELECT ice.date, di.total_income, COALESCE(SUM(ss.count),0) as total_items_sold
      FROM indian_calendar_events ice
      LEFT JOIN daily_income di ON ice.date=di.date
      LEFT JOIN snack_sales ss ON ice.date=ss.date
      WHERE ice.event_type=$1 AND ice.date < $2
      GROUP BY ice.date, di.total_income ORDER BY ice.date DESC LIMIT 5
    `, [event.type, targetDate]);
    if (rows.length > 0) {
      const avgIncome = rows.reduce((a,b) => a+(b.total_income||0), 0) / rows.length;
      const avgSold   = rows.reduce((a,b) => a+parseInt(b.total_items_sold), 0) / rows.length;
      contexts.push(`Past ${event.type} days: avg ₹${Math.round(avgIncome)} income, ${Math.round(avgSold)} items sold`);
    }
  }
  return contexts.join(' | ') || null;
}

module.exports = { generateDailyRecommendation, getPersonalizedInsights };