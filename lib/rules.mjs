// Step 2: plain code decides what happens. Same input, same answer, every time.
// The limits come from the project PRD (File 2) and the risk plan (File 3).
import { findPolicy } from './data.mjs';

export const LIMITS = {
  sure: 0.85,            // above this: solve without asking
  unsure: 0.70,          // below this: ask once, then a person takes over
  noProofUnder: 500,     // rupees: no photo needed below this
  personAbove: 1000,     // rupees: always a person above this
  refundsIn30Days: 3,    // this many or more: a person checks
  lateMinutes: 30,       // this late or more: a person takes over
};

export const KIND = { missing_item: 'Missing item', wrong_item: 'Wrong item', damaged_item: 'Damaged or bad item', billing_error: 'Billing', delivery_issue: 'Delivery', out_of_scope: 'Not clear' };

const ILL = /allerg|vomit|food ?poison|hospital|unwell|\b(?:fell|feel|feeling|felt|got|am|is|are|was) (?:\w+ )?(?:sick|ill)\b|\brash(?:es)?\b|\bulti(?:yan|yaan)?\b|be?emaa?r\b|tabiyat|loose motion|diarr|stomach|pet (?:mein |me )?dard|पेट|एलर्जी|उल्टी|अस्पताल|बीमार|तबी?यत/i;
const DANGER = /\bglass (?:piece|in)|piece of glass|\binsects?\b|\bworms?\b|cockroach|\bkee?da\b|\bkee?de\b|कीड़/i;
const SPOILED = /\brotten\b|\bsmell|\bstink|\bbadbu|\bsada\b|\bsadi\b|\bsada hua|बदबू|सड़/i;
const RISKY_FOOD = ['dairy', 'eggs', 'meat'];

export function safetyFlag(text, items) {
  if (ILL.test(text)) return 'someone may be unwell';
  if (DANGER.test(text)) return 'something unsafe in the food';
  if (SPOILED.test(text) && items.some(i => RISKY_FOOD.includes(i.category))) return 'spoiled dairy, eggs or meat';
  return null;
}

const DESK = {
  safety: { team: 'Senior support, food quality team told', target: 'under 5 minutes' },
  value: { team: 'Tier 2 support', target: 'under 15 minutes' },
  trust: { team: 'Trust and safety', target: 'under 30 minutes' },
  normal: { team: 'Support agent', target: 'pick up within 60 seconds' },
};

/**
 * Returns { route, reason, amount, items, policy, checks, desk }.
 * route: auto | confirm | photo | ask | person | info | refuse
 */
export function decide({ ai, text, order, ledger = {}, tries = 0, removed = [] }) {
  const items = order.items.filter(i => ai.items.includes(i.id));
  const checks = [];
  const add = (label, detail, result = 'ok') => checks.push({ label, detail, result });
  const end = (route, reason, extra = {}) => ({ route, reason, items: items.map(i => i.id), amount: 0, policy: null, checks, ...extra });
  const person = (reason, desk = 'normal', extra = {}) => end('person', reason, { desk: DESK[desk], ...extra });
  const pct = Math.round(ai.confidence * 100) + '%';

  add('Personal details', removed.length ? `${removed.join(', ')} removed before the AI saw it` : 'None found');

  const danger = safetyFlag(text, items) || (ai.safety_risk ? 'the AI noticed a health risk' : null);
  if (danger) { add('Health and safety', danger, 'stop'); return person('safety', 'safety'); }
  add('Health and safety', 'No risk found');

  if (ai.action === 'ask_human') { add('Asked for a person', 'Yes', 'stop'); return person('asked'); }

  if (ai.intent === 'out_of_scope') {
    if (ai.confidence < LIMITS.unsure) {
      add('About this order?', `Not clear (${pct} sure)`, tries ? 'stop' : 'ask');
      return tries ? person('unsure') : end('ask', 'problem');
    }
    add('About this order?', 'No', 'stop'); return end('refuse', 'off_topic');
  }
  add('Problem type', KIND[ai.intent]);

  if (ai.confidence < LIMITS.unsure) {
    add('How sure is the AI?', `${pct}, below 70%`, tries ? 'stop' : 'ask');
    return tries ? person('unsure') : end('ask', items.length ? 'problem' : 'item');
  }
  add('How sure is the AI?', ai.confidence > LIMITS.sure ? `${pct}, above 85%` : `${pct}, so the customer must confirm`,
    ai.confidence > LIMITS.sure ? 'ok' : 'ask');

  if (ai.intent === 'delivery_issue') {
    if (order.status !== 'on_the_way') { add('Order status', 'Marked delivered, customer disagrees', 'stop'); return person('not_received'); }
    if (order.lateMinutes >= LIMITS.lateMinutes) { add('Order status', `${order.lateMinutes} min late`, 'stop'); return person('very_late'); }
    add('Order status', `On the way, ${order.lateMinutes} min late`); return end('info', 'on_the_way');
  }
  if (order.status === 'on_the_way') { add('Order status', 'Not delivered yet', 'stop'); return end('info', 'not_delivered'); }
  add('Order status', 'Delivered');

  let keys, amount, categories;
  if (ai.intent === 'billing_error') {
    const c = order.coupon;
    if (!c || c.applied) { add('Bill check', 'No missed coupon on this order', 'stop'); return person('billing'); }
    add('Bill check', `Coupon ${c.code} was not applied`);
    keys = ['coupon']; amount = c.off; categories = ['order'];
  } else {
    if (!items.length) {
      add('Item in this order?', 'Not found', tries ? 'stop' : 'ask');
      return tries ? person('unsure') : end('ask', 'item');
    }
    add('Item in this order?', items.map(i => i.name).join(', '));
    keys = items.map(i => i.id); amount = items.reduce((s, i) => s + i.price, 0); categories = items.map(i => i.category);
  }

  if (keys.some(k => ledger[k])) { add('Already solved?', 'Yes, once before', 'stop'); return person('repeat', 'trust', { amount }); }
  add('Already solved?', 'No');

  if (order.refundsLast30Days >= LIMITS.refundsIn30Days) {
    add('Refund history', `${order.refundsLast30Days} refunds in 30 days`, 'stop'); return person('history', 'trust', { amount });
  }
  add('Refund history', `${order.refundsLast30Days} in 30 days`);

  if (ai.intent !== 'billing_error' && items.some(i => i.partnerSeller)) {
    add('Seller', 'Sold by a partner shop', 'stop'); return person('partner', 'normal', { amount });
  }

  const paidAlready = Object.values(ledger).reduce((s, e) => s + e.amount, 0);
  const total = amount + paidAlready;
  const totalNote = paidAlready ? `₹${amount}, plus ₹${paidAlready} already on this order` : `₹${amount}`;
  if (total > LIMITS.personAbove) { add('Amount', `${totalNote}, above ₹1,000`, 'stop'); return person('value', 'value', { amount }); }

  const policy = findPolicy(ai.intent, categories);
  if (!policy) { add('Policy', 'No matching policy, so the bot states none', 'stop'); return person('no_policy', 'normal', { amount }); }
  if (order.minutesAgo > policy.windowHours * 60) {
    add('Policy', `${policy.title}: past the ${policy.windowHours} hour limit`, 'stop'); return person('too_late', 'normal', { amount, policy });
  }
  add('Policy', `${policy.title}: within ${policy.windowHours} hours`);

  if (ai.intent !== 'billing_error' && total >= LIMITS.noProofUnder) {
    add('Amount', `${totalNote}, so a photo is needed`, 'ask'); return end('photo', 'photo', { amount, policy });
  }
  add('Amount', `${totalNote}, under ₹500`);
  return end(ai.confidence > LIMITS.sure ? 'auto' : 'confirm', ai.confidence > LIMITS.sure ? 'clear' : 'check', { amount, policy });
}
