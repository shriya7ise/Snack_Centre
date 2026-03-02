// Indian Calendar utilities
// Precomputed important dates for 2024-2026
// In production, integrate with a proper Panchang API

const INDIAN_EVENTS_2024_2026 = [
  // Amavasya (New Moon - Upavas for many)
  { date: '2024-01-11', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-02-09', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-03-10', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-04-08', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-05-08', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-06-06', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-07-05', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-08-04', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-09-02', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-10-02', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-11-01', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-12-01', name: 'Amavasya', type: 'amavasya' },
  { date: '2024-12-30', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-01-29', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-02-28', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-03-29', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-04-27', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-05-26', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-06-25', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-07-24', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-08-23', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-09-21', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-10-21', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-11-20', name: 'Amavasya', type: 'amavasya' },
  { date: '2025-12-20', name: 'Amavasya', type: 'amavasya' },
  { date: '2026-01-18', name: 'Amavasya', type: 'amavasya' },
  { date: '2026-02-17', name: 'Amavasya', type: 'amavasya' },
  { date: '2026-03-18', name: 'Amavasya', type: 'amavasya' },

  // Chaturthi (Ganesh - 4th day after new moon / full moon)
  { date: '2024-01-14', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-02-13', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-03-14', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-04-12', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-05-12', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-06-10', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-07-10', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-08-07', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-09-07', name: 'Ganesh Chaturthi (Major)', type: 'chaturthi' },
  { date: '2024-10-06', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-11-05', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2024-12-04', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-01-02', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-02-01', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-03-02', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-04-01', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-05-01', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-05-30', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-06-28', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-07-27', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-08-27', name: 'Ganesh Chaturthi (Major)', type: 'chaturthi' },
  { date: '2025-09-25', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-10-24', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-11-23', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2025-12-22', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2026-01-21', name: 'Vinayaka Chaturthi', type: 'chaturthi' },
  { date: '2026-02-20', name: 'Vinayaka Chaturthi', type: 'chaturthi' },

  // Ekadashi (11th day - major upavas)
  { date: '2024-01-21', name: 'Saphala Ekadashi', type: 'ekadashi' },
  { date: '2024-02-20', name: 'Jaya Ekadashi', type: 'ekadashi' },
  { date: '2024-03-20', name: 'Amalaki Ekadashi', type: 'ekadashi' },
  { date: '2024-04-19', name: 'Kamada Ekadashi', type: 'ekadashi' },
  { date: '2024-05-18', name: 'Mohini Ekadashi', type: 'ekadashi' },
  { date: '2024-06-17', name: 'Nirjala Ekadashi', type: 'ekadashi' },
  { date: '2024-07-17', name: 'Devshayani Ekadashi', type: 'ekadashi' },
  { date: '2024-08-15', name: 'Putrada Ekadashi', type: 'ekadashi' },
  { date: '2024-09-14', name: 'Parsva Ekadashi', type: 'ekadashi' },
  { date: '2024-10-13', name: 'Rama Ekadashi', type: 'ekadashi' },
  { date: '2024-11-12', name: 'Devutthana Ekadashi', type: 'ekadashi' },
  { date: '2024-12-11', name: 'Mokshada Ekadashi', type: 'ekadashi' },
  { date: '2025-01-10', name: 'Saphala Ekadashi', type: 'ekadashi' },
  { date: '2025-02-08', name: 'Jaya Ekadashi', type: 'ekadashi' },
  { date: '2025-03-10', name: 'Amalaki Ekadashi', type: 'ekadashi' },
  { date: '2025-04-09', name: 'Kamada Ekadashi', type: 'ekadashi' },
  { date: '2025-05-08', name: 'Mohini Ekadashi', type: 'ekadashi' },
  { date: '2025-06-06', name: 'Nirjala Ekadashi', type: 'ekadashi' },
  { date: '2025-07-06', name: 'Devshayani Ekadashi', type: 'ekadashi' },
  { date: '2025-08-05', name: 'Putrada Ekadashi', type: 'ekadashi' },
  { date: '2025-09-03', name: 'Parsva Ekadashi', type: 'ekadashi' },
  { date: '2025-10-02', name: 'Rama Ekadashi', type: 'ekadashi' },
  { date: '2025-11-01', name: 'Devutthana Ekadashi', type: 'ekadashi' },
  { date: '2025-11-30', name: 'Mokshada Ekadashi', type: 'ekadashi' },
  { date: '2025-12-30', name: 'Saphala Ekadashi', type: 'ekadashi' },
  { date: '2026-01-28', name: 'Jaya Ekadashi', type: 'ekadashi' },
  { date: '2026-02-26', name: 'Vijaya Ekadashi', type: 'ekadashi' },

  // Purnima (Full Moon)
  { date: '2024-01-25', name: 'Purnima', type: 'purnima' },
  { date: '2024-02-24', name: 'Maghi Purnima', type: 'purnima' },
  { date: '2024-03-25', name: 'Holi Purnima', type: 'purnima' },
  { date: '2024-04-23', name: 'Hanuman Jayanti', type: 'purnima' },
  { date: '2024-05-23', name: 'Buddha Purnima', type: 'purnima' },
  { date: '2024-06-22', name: 'Vat Purnima', type: 'purnima' },
  { date: '2024-07-21', name: 'Guru Purnima', type: 'purnima' },
  { date: '2024-08-19', name: 'Raksha Bandhan', type: 'purnima' },
  { date: '2024-09-18', name: 'Purnima', type: 'purnima' },
  { date: '2024-10-17', name: 'Sharad Purnima', type: 'purnima' },
  { date: '2024-11-15', name: 'Kartik Purnima', type: 'purnima' },
  { date: '2024-12-15', name: 'Margashirsha Purnima', type: 'purnima' },
  { date: '2025-01-13', name: 'Paush Purnima', type: 'purnima' },
  { date: '2025-02-12', name: 'Maghi Purnima', type: 'purnima' },
  { date: '2025-03-14', name: 'Holi Purnima', type: 'purnima' },
  { date: '2025-04-12', name: 'Hanuman Jayanti', type: 'purnima' },
  { date: '2025-05-12', name: 'Buddha Purnima', type: 'purnima' },
  { date: '2025-06-11', name: 'Vat Purnima', type: 'purnima' },
  { date: '2025-07-10', name: 'Guru Purnima', type: 'purnima' },
  { date: '2025-08-09', name: 'Raksha Bandhan', type: 'purnima' },
  { date: '2025-09-07', name: 'Purnima', type: 'purnima' },
  { date: '2025-10-07', name: 'Sharad Purnima', type: 'purnima' },
  { date: '2025-11-05', name: 'Kartik Purnima', type: 'purnima' },
  { date: '2025-12-04', name: 'Margashirsha Purnima', type: 'purnima' },
  { date: '2026-01-03', name: 'Paush Purnima', type: 'purnima' },
  { date: '2026-02-01', name: 'Maghi Purnima', type: 'purnima' },
  { date: '2026-03-03', name: 'Holi Purnima', type: 'purnima' },

  // Major Festivals
  { date: '2024-01-14', name: 'Makar Sankranti', type: 'festival' },
  { date: '2024-01-22', name: 'Ram Mandir Pran Pratishtha', type: 'festival' },
  { date: '2024-03-25', name: 'Holi', type: 'festival' },
  { date: '2024-04-14', name: 'Gudi Padwa', type: 'festival' },
  { date: '2024-04-17', name: 'Ram Navami', type: 'festival' },
  { date: '2024-08-15', name: 'Independence Day', type: 'festival' },
  { date: '2024-09-07', name: 'Ganesh Chaturthi Start', type: 'festival' },
  { date: '2024-10-02', name: 'Gandhi Jayanti / Navratri Start', type: 'festival' },
  { date: '2024-10-12', name: 'Dussehra', type: 'festival' },
  { date: '2024-11-01', name: 'Diwali', type: 'festival' },
  { date: '2024-11-15', name: 'Kartik Purnima', type: 'festival' },
  { date: '2024-12-25', name: 'Christmas', type: 'festival' },
  { date: '2025-01-14', name: 'Makar Sankranti', type: 'festival' },
  { date: '2025-03-14', name: 'Holi', type: 'festival' },
  { date: '2025-03-30', name: 'Gudi Padwa', type: 'festival' },
  { date: '2025-04-06', name: 'Ram Navami', type: 'festival' },
  { date: '2025-08-15', name: 'Independence Day', type: 'festival' },
  { date: '2025-08-27', name: 'Ganesh Chaturthi', type: 'festival' },
  { date: '2025-10-02', name: 'Gandhi Jayanti', type: 'festival' },
  { date: '2025-10-20', name: 'Diwali', type: 'festival' },
  { date: '2025-12-25', name: 'Christmas', type: 'festival' },
  { date: '2026-01-14', name: 'Makar Sankranti', type: 'festival' },

  // Monday Upavas (Somvar Vrat - recurring)
  // These need to be computed dynamically

  // Pradosh Vrat (13th tithi)
  { date: '2024-01-23', name: 'Pradosh Vrat', type: 'upavas' },
  { date: '2024-02-22', name: 'Pradosh Vrat', type: 'upavas' },
  { date: '2025-01-12', name: 'Pradosh Vrat', type: 'upavas' },
  { date: '2025-02-10', name: 'Pradosh Vrat', type: 'upavas' },
];

function getEventsForDate(dateStr) {
  return INDIAN_EVENTS_2024_2026.filter(e => e.date === dateStr);
}

function getEventsForMonth(year, month) {
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  return INDIAN_EVENTS_2024_2026.filter(e => e.date.startsWith(prefix));
}

function getUpcomingEvents(daysAhead = 7) {
  const today = new Date();
  const result = [];
  for (let i = 0; i <= daysAhead; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const events = getEventsForDate(dateStr);
    if (events.length > 0) {
      result.push({ date: dateStr, events });
    }
  }
  return result;
}

function isUpavasDay(dateStr) {
  const events = getEventsForDate(dateStr);
  return events.some(e => ['upavas', 'ekadashi', 'amavasya', 'chaturthi'].includes(e.type));
}

function getEventTypeLabel(type) {
  const labels = {
    amavasya: 'Amavasya 🌑',
    chaturthi: 'Chaturthi 🐘',
    ekadashi: 'Ekadashi 🌿',
    purnima: 'Purnima 🌕',
    festival: 'Festival 🎉',
    upavas: 'Upavas 🙏',
  };
  return labels[type] || type;
}

module.exports = {
  getEventsForDate,
  getEventsForMonth,
  getUpcomingEvents,
  isUpavasDay,
  getEventTypeLabel,
  ALL_EVENTS: INDIAN_EVENTS_2024_2026,
};
