// Sample data only. No real customers, orders or company policies.
const MIN = 60_000;

export const ORDERS = {
  '4821': { id: '4821', status: 'delivered', minutesAgo: 12, refundsLast30Days: 0, items: [
    { id: 'milk', name: 'Toned milk 1 L', price: 45, category: 'dairy', inStock: true },
    { id: 'onion', name: 'Onion 1 kg', price: 42, category: 'produce', inStock: true },
    { id: 'bread', name: 'Brown bread 400 g', price: 50, category: 'bakery', inStock: true },
    { id: 'noodles', name: 'Instant noodles, pack of 4', price: 56, category: 'packaged', inStock: true },
    { id: 'paneer', name: 'Paneer 200 g', price: 95, category: 'dairy', inStock: false } ] },
  '4822': { id: '4822', status: 'delivered', minutesAgo: 35, refundsLast30Days: 1, items: [
    { id: 'olive_oil', name: 'Olive oil 1 L', price: 649, category: 'packaged', inStock: false },
    { id: 'earbuds', name: 'Wireless earbuds', price: 1299, category: 'electronics', inStock: true },
    { id: 'cable', name: 'USB-C charging cable', price: 199, category: 'electronics', inStock: true, partnerSeller: true },
    { id: 'dishwash', name: 'Dishwash liquid 500 ml', price: 99, category: 'packaged', inStock: true } ] },
  '4823': { id: '4823', status: 'delivered', minutesAgo: 60, refundsLast30Days: 0,
    coupon: { code: 'FLAT50', off: 50, applied: false }, items: [
    { id: 'rice', name: 'Basmati rice 5 kg', price: 489, category: 'packaged', inStock: true },
    { id: 'salt', name: 'Salt 1 kg', price: 28, category: 'packaged', inStock: true },
    { id: 'detergent', name: 'Detergent 1 kg', price: 95, category: 'packaged', inStock: true } ] },
  '4824': { id: '4824', status: 'on_the_way', lateMinutes: 18, etaMinutes: 6, refundsLast30Days: 0, items: [
    { id: 'eggs', name: 'Eggs, pack of 12', price: 96, category: 'eggs', inStock: true },
    { id: 'butter', name: 'Butter 100 g', price: 58, category: 'dairy', inStock: true } ] },
  '4825': { id: '4825', status: 'delivered', minutesAgo: 3 * 24 * 60, refundsLast30Days: 0, items: [
    { id: 'apples', name: 'Apples 1 kg', price: 180, category: 'produce', inStock: true },
    { id: 'shampoo', name: 'Shampoo 340 ml', price: 240, category: 'packaged', inStock: true } ] },
  '4826': { id: '4826', status: 'delivered', minutesAgo: 20, refundsLast30Days: 5, items: [
    { id: 'cola', name: 'Cola 750 ml', price: 40, category: 'packaged', inStock: true },
    { id: 'chips', name: 'Potato chips', price: 20, category: 'packaged', inStock: true } ] },
};

// A small policy book. Looked up by problem type and product type, not guessed by the AI.
// Electronics are left out on purpose: no policy means the bot must not state one.
const FOOD = ['dairy', 'produce', 'bakery', 'eggs'];
export const POLICIES = [
  { id: 'P1', title: 'Missing or wrong item', intents: ['missing_item', 'wrong_item'], categories: [...FOOD, 'packaged'], windowHours: 24,
    text: 'Report within 24 hours of delivery. Refund or replacement.' },
  { id: 'P2', title: 'Damaged or expired fresh food', intents: ['damaged_item'], categories: FOOD, windowHours: 24,
    text: 'Report within 24 hours of delivery. Refund or replacement.' },
  { id: 'P3', title: 'Damaged or expired packaged item', intents: ['damaged_item'], categories: ['packaged'], windowHours: 48,
    text: 'Report within 48 hours of delivery. Refund or replacement.' },
  { id: 'P4', title: 'Coupon not applied', intents: ['billing_error'], categories: ['order'], windowHours: 168,
    text: 'Report within 7 days. The missed discount is returned to the wallet.' },
];

export function findPolicy(intent, categories) {
  const found = categories.map(c => POLICIES.find(p => p.intents.includes(intent) && p.categories.includes(c)));
  if (!found.length || found.some(p => !p)) return null;
  // Several product types in one complaint: use the strictest time limit.
  return found.reduce((a, b) => (b.windowHours < a.windowHours ? b : a));
}

export function deliveredAt(order, sessionStart) {
  return order.minutesAgo == null ? null : sessionStart - order.minutesAgo * MIN;
}
