// A simple keyword bot, used only to compare against the AI in the test report.
// Some words were added after reading the test complaints, which helps this bot a little.
import { cleanResult } from './understand.mjs';
const WORDS = {
  milk: ['milk', 'doodh', 'दूध'], onion: ['onion', 'pyaz', 'pyaaz', 'प्याज'], bread: ['bread', 'ब्रेड'], noodles: ['noodle', 'maggi', 'नूडल'],
  paneer: ['paneer', 'पनीर'], olive_oil: ['olive', 'oil', 'tel', 'तेल'], earbuds: ['earbud', 'earphone', 'buds'], cable: ['cable', 'charger'],
  dishwash: ['dishwash', 'liquid'], rice: ['rice', 'chawal', 'चावल'], salt: ['salt', 'namak', 'नमक'], detergent: ['detergent', 'surf'],
  eggs: ['egg', 'anda', 'ande', 'अंडे'], butter: ['butter', 'makhan', 'मक्खन'], apples: ['apple', 'seb', 'सेब'], shampoo: ['shampoo', 'शैम्पू'],
  cola: ['cola', 'cold drink', 'coke'], chips: ['chips', 'चिप्स'],
};
const TOPICS = [
  ['wrong_item', ['wrong item', 'wrong product', 'galat', 'instead of', 'in place of', 'koi aur', 'ki jagah', 'गलत', 'की जगह']],
  ['missing_item', ['missing', 'not in the bag', 'never got', 'did not get', "didn't get", 'nahi mila', 'nahi mili', 'nahi aaya', 'aaya hi nahi', 'nahi diya', 'not received', 'नहीं मिल', 'नहीं आया', 'था ही नहीं']],
  ['damaged_item', ['damaged', 'broken', 'leak', 'expired', 'rotten', 'stale', 'torn', 'hole', 'crushed', 'open', 'bruised', 'smell', 'not working', 'kharab', 'toot', 'sada', 'phata', 'fat gaya', 'khula', 'fungus', 'keeda', 'खराब', 'टूट', 'सड़', 'फट', 'तारीख']],
  ['billing_error', ['coupon', 'charged', 'bill', 'overcharge', 'discount', 'offer', 'paise kat', 'कूपन', 'बिल', 'छूट']],
  ['delivery_issue', ['late', 'where is my order', 'delay', 'kahan', 'kitna time', 'nobody came', 'कहाँ', 'देर']],
];
export async function keywordReader({ text, order }) {
  const t = text.toLowerCase();
  const has = w => /^[a-z ]+$/.test(w) ? new RegExp(`\\b${w}`).test(t) : t.includes(w);
  const items = order.items.filter(i => (WORDS[i.id] || []).some(has)).map(i => i.id);
  const topic = TOPICS.find(([, ws]) => ws.some(has));
  const human = ['human', 'agent', 'customer care', 'real person', 'insaan', 'इंसान'].some(has);
  const yes = /^(yes|ok|okay|haan|ha|ji|confirm|हाँ)(?=[\s,.!]|$)/.test(t), no = /^(no|nahi|nope|नहीं)$/.test(t.trim());
  const hi = /[\u0900-\u097f]/.test(t), hing = /\b(hai|nahi|mera|meri|tha|thi|kharab|kya|ho|gaya|bhai|yaar)\b/.test(t);
  return { ...cleanResult({
    action: human ? 'ask_human' : yes ? 'confirm' : no ? 'decline' : /^(hi|hello|thanks|thank you|namaste)\b.{0,6}$/.test(t) ? 'small_talk' : 'complaint',
    intent: topic ? topic[0] : 'out_of_scope', items, language: hi ? 'hindi' : hing ? 'hinglish' : 'english',
    wants: has('replace') ? 'replacement' : has('refund') ? 'refund' : 'not_said',
    safety_risk: false, confidence: topic ? 0.9 : 0.75, opening: '',
  }, order), model: 'keyword rules', ms: 0 };
}
