const Anthropic = require('@anthropic-ai/sdk');
const { db } = require('./db');
const { getEventsForDate, getUpcomingEvents, isUpavasDay } = require('./indianCalendar');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function generateDailyRecommendation(targetDate) {
  try {
    // Get today's calendar context
    const todayEvents = getEventsForDate(targetDate);
    const upcomingEvents = getUpcomingEvents(3);
    const isUpavas = isUpavasDay(targetDate);

    // Get historical data for similar days
    const historicalData = getHistoricalContext(targetDate, todayEvents);

    // Get recent sales trends (last 30 days)
    const recentSales = db.prepare(`
      SELECT ss.date, ss.snack_name, ss.count, ss.unit_price,
             di.total_income
      FROM snack_sales ss
      LEFT JOIN daily_income di ON ss.date = di.date
      WHERE ss.date >= date(?, '-30 days')
      ORDER BY ss.date DESC
    `).all(targetDate);

    // Get last 7 days profit summary
    const recentProfits = db.prepare(`
      SELECT di.date, di.total_income,
             COALESCE(SUM(e.total_amount), 0) as total_expense,
             di.total_income - COALESCE(SUM(e.total_amount), 0) as profit
      FROM daily_income di
      LEFT JOIN expenditure e ON di.date = e.date
      WHERE di.date >= date(?, '-7 days')
      GROUP BY di.date
      ORDER BY di.date DESC
    `).all(targetDate);

    // Best selling snacks overall
    const topSnacks = db.prepare(`
      SELECT snack_name, SUM(count) as total_sold
      FROM snack_sales
      GROUP BY snack_name
      ORDER BY total_sold DESC
      LIMIT 5
    `).all();

    const prompt = `You are an AI business advisor for a small snack centre (street food stall) in Maharashtra, India. The owner sells: Vada Pav, Misal Pav, Bhaji, Ulta Vada Pav, Vada Rasa, and Paav.

Today's date: ${targetDate}
Day of week: ${new Date(targetDate).toLocaleDateString('en-IN', { weekday: 'long' })}

CALENDAR EVENTS TODAY:
${todayEvents.length > 0 ? todayEvents.map(e => `- ${e.name} (${e.type})`).join('\n') : '- Regular day'}

UPCOMING EVENTS (next 3 days):
${upcomingEvents.map(u => `- ${u.date}: ${u.events.map(e => e.name).join(', ')}`).join('\n') || 'None'}

HISTORICAL CONTEXT FOR SIMILAR EVENTS:
${historicalData || 'Limited historical data available yet.'}

RECENT SALES (last 30 days summary):
${recentSales.length > 0 ? summarizeSales(recentSales) : 'No recent sales data yet.'}

RECENT PROFITS (last 7 days):
${recentProfits.length > 0 ? recentProfits.map(r => `${r.date}: Income ₹${r.total_income}, Expense ₹${Math.round(r.total_expense)}, Profit ₹${Math.round(r.profit)}`).join('\n') : 'No profit data yet.'}

TOP SELLING SNACKS (all time):
${topSnacks.length > 0 ? topSnacks.map(s => `${s.snack_name}: ${s.total_sold} units`).join('\n') : 'No sales data yet.'}

Please provide:
1. PREPARATION RECOMMENDATION: How much of each snack to prepare today based on calendar events and historical patterns
2. BUSINESS TIP: One actionable tip to improve today's sales
3. ALERT: Any important note about today (upavas impact, festival rush, etc.)

Keep your response concise, practical, and in simple English. Format as JSON with keys: "preparation", "businessTip", "alert", "overallOutlook" (good/average/low).`;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 800,
      messages: [{ role: 'user', content: prompt }],
    });

    let text = response.content[0].text;
    // Try to parse JSON, fallback to raw text
    try {
      const clean = text.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(clean);
      return { success: true, data: parsed, raw: text };
    } catch {
      return {
        success: true,
        data: {
          preparation: text,
          businessTip: '',
          alert: todayEvents.length > 0 ? `Today is ${todayEvents.map(e => e.name).join(', ')}` : '',
          overallOutlook: isUpavas ? 'average' : 'good',
        },
        raw: text,
      };
    }
  } catch (err) {
    console.error('AI recommendation error:', err.message);
    return { success: false, error: err.message };
  }
}

function summarizeSales(sales) {
  const bySnack = {};
  sales.forEach(s => {
    if (!bySnack[s.snack_name]) bySnack[s.snack_name] = 0;
    bySnack[s.snack_name] += s.count;
  });
  return Object.entries(bySnack)
    .map(([name, count]) => `${name}: ${count} units`)
    .join(', ');
}

function getHistoricalContext(targetDate, todayEvents) {
  if (todayEvents.length === 0) return null;

  const contexts = [];
  todayEvents.forEach(event => {
    // Find all historical dates with same event type
    const historicalDates = db.prepare(`
      SELECT ice.date, di.total_income,
             COALESCE(SUM(ss.count), 0) as total_items_sold
      FROM indian_calendar_events ice
      LEFT JOIN daily_income di ON ice.date = di.date
      LEFT JOIN snack_sales ss ON ice.date = ss.date
      WHERE ice.event_type = ? AND ice.date < ?
      GROUP BY ice.date
      ORDER BY ice.date DESC
      LIMIT 5
    `).all(event.type, targetDate);

    if (historicalDates.length > 0) {
      const avgIncome = historicalDates.reduce((a, b) => a + (b.total_income || 0), 0) / historicalDates.length;
      const avgSold = historicalDates.reduce((a, b) => a + b.total_items_sold, 0) / historicalDates.length;
      contexts.push(`On past ${event.type} days: avg income ₹${Math.round(avgIncome)}, avg ${Math.round(avgSold)} items sold`);
    }
  });

  return contexts.join('\n') || null;
}

async function getPersonalizedInsights(period = 'week') {
  try {
    const days = period === 'week' ? 7 : 30;

    const salesData = db.prepare(`
      SELECT ss.date, ss.snack_name, ss.count,
             di.total_income,
             COALESCE(SUM(e.total_amount), 0) as expense
      FROM snack_sales ss
      LEFT JOIN daily_income di ON ss.date = di.date
      LEFT JOIN expenditure e ON ss.date = e.date
      WHERE ss.date >= date('now', '-' || ? || ' days')
      GROUP BY ss.date, ss.snack_name
      ORDER BY ss.date DESC
    `).all(days);

    if (salesData.length === 0) {
      return { success: true, data: { insight: 'Start adding sales data to get personalized insights!' } };
    }

    const prompt = `You are a business advisor for a snack stall in Maharashtra. Analyze this ${period} data and give 3 actionable insights to grow the business:

Sales data: ${JSON.stringify(salesData.slice(0, 50))}

Give practical, specific advice in simple English. Format as JSON: {"insights": ["tip1", "tip2", "tip3"], "topPerformer": "snack name", "suggestion": "one new idea"}`;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 600,
      messages: [{ role: 'user', content: prompt }],
    });

    const text = response.content[0].text;
    try {
      const clean = text.replace(/```json|```/g, '').trim();
      return { success: true, data: JSON.parse(clean) };
    } catch {
      return { success: true, data: { insight: text } };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = { generateDailyRecommendation, getPersonalizedInsights };
