// Runs one chat: read the message, apply the rules, act once, record everything.
import { ORDERS } from './data.mjs';
import { hidePersonalData } from './privacy.mjs';
import { decide, KIND } from './rules.mjs';
import { say, safeOpening } from './replies.mjs';

export const MAX_TEXT = 400, MAX_AI_MESSAGES = 30;
const uid = () => crypto.randomUUID().slice(0, 8);

const newChat = () => ({ lang: 'english', tries: 0, ledger: {}, pending: null, last: null, ticket: null, slip: null,
  messages: [{ id: uid(), from: 'ai', text: say('hello', 'english') }] });

export function newSession(id = crypto.randomUUID(), now = Date.now()) {
  return { id, createdAt: now, aiMessages: 0, tickets: [], chats: Object.fromEntries(Object.keys(ORDERS).map(o => [o, newChat()])) };
}

/** Demo only: "Try a situation" starts that sample order from the beginning. */
export function restartOrder(session, { orderId }) {
  open(session, orderId);
  for (const t of session.tickets) if (t.orderId === orderId && t.open) { t.open = false; t.result = 'restarted'; }
  session.chats[orderId] = newChat();
  return session;
}

export class BadRequest extends Error {}
function open(session, orderId) {
  const order = Object.hasOwn(ORDERS, orderId) ? ORDERS[orderId] : null;
  if (!order) throw new BadRequest('Unknown order');
  return { order, chat: session.chats[orderId] };
}
const post = (chat, from, text, extra = {}) => { const m = { id: uid(), from, text, ...extra }; chat.messages.push(m); return m; };
const names = (order, keys) => keys.map(k => k === 'coupon' ? `coupon ${order.coupon.code}` : order.items.find(i => i.id === k).name).join(', ');
const cost = (order, k) => k === 'coupon' ? order.coupon.off : order.items.find(i => i.id === k).price;
const inStock = (order, keys) => keys.every(k => k !== 'coupon' && order.items.find(i => i.id === k).inStock);

/** Every payout goes through here. An item already in the ledger can never be paid twice. */
function pay(order, chat, keys, kind, by) {
  if (keys.some(k => chat.ledger[k])) return false;
  for (const k of keys) chat.ledger[k] = { kind, amount: cost(order, k), by };
  return true;
}

function handOver(session, order, chat, d, customerText, ai) {
  const t = { id: `T-${1001 + session.tickets.length}`, orderId: order.id, open: true, reason: d.reason, desk: d.desk,
    problem: ai ? KIND[ai.intent] : null, confidence: ai ? ai.confidence : null, items: d.items, amount: d.amount,
    policy: d.policy ? d.policy.title : null, customerText, checks: d.checks };
  session.tickets.push(t);
  chat.ticket = t.id; chat.pending = null; chat.tries = 0;
  return t;
}

/** Read-only step: hides personal data and asks the AI. Runs once even if saving has to retry. */
export async function readMessage(session, { orderId, text }, reader) {
  const { order, chat } = open(session, orderId);
  const clean = hidePersonalData(String(text ?? '').trim().slice(0, MAX_TEXT));
  if (!clean.text) throw new BadRequest('Empty message');
  if (chat.ticket) return { clean, ai: null, toAgent: true };
  if (session.aiMessages >= MAX_AI_MESSAGES) return { clean, ai: null, error: 'session_limit' };
  const history = chat.messages.slice(1).map(m => ({ from: m.from === 'user' ? 'customer' : 'assistant', text: m.text }));
  try { return { clean, ai: await reader({ text: clean.text, order, history }) }; }
  catch (e) { return { clean, ai: null, error: e.kind || 'server' }; }
}

/** Write step: no network calls, so it is safe to run again on a fresh copy of the session. */
export function applyMessage(session, { orderId }, { clean, ai, error }) {
  const { order, chat } = open(session, orderId);
  post(chat, 'user', clean.text);
  if (chat.ticket) return session;
  session.aiMessages++;
  if (!ai) {
    const checks = [{ label: 'AI service', detail: error === 'session_limit' ? 'Message limit for this demo chat reached' : 'Not available, so a person takes over', result: 'stop' }];
    const d = { reason: 'ai_down', items: [], amount: 0, policy: null, checks, desk: { team: 'Support agent', target: 'within 30 minutes' } };
    const t = handOver(session, order, chat, d, clean.text, null);
    chat.slip = { route: 'person', checks, amount: 0, ticket: t.id, error };
    post(chat, 'ai', say('ai_down', 'english'), { card: { type: 'person', ticket: t.id, desk: d.desk } });
    return session;
  }
  chat.lang = ai.language;
  const lang = chat.lang;
  const meta = { problem: ai.intent, confidence: ai.confidence, model: ai.model, ms: ai.ms, language: lang };

  // Health and safety beats every shortcut below.
  const d = decide({ ai, text: clean.text, order, ledger: chat.ledger, tries: chat.tries, removed: clean.removed });
  const urgent = d.route === 'person' && ['safety', 'asked'].includes(d.reason);
  if (!urgent) {
    if (ai.action === 'small_talk') { post(chat, 'ai', say('small_talk', lang)); return session; }
    if (ai.action === 'confirm' || ai.action === 'decline') {
      if (chat.pending && !(ai.action === 'confirm' && chat.pending.needsPhoto)) return answerOffer(session, { orderId, yes: ai.action === 'confirm', offerId: chat.pending.id });
      if (chat.pending) { post(chat, 'ai', say('photo', lang, { what: names(order, chat.pending.keys), amount: chat.pending.amount })); return session; }
      post(chat, 'ai', say(ai.action === 'confirm' ? 'nothing_open' : 'declined', lang)); return session;
    }
    if (ai.action.startsWith('switch_to_')) {
      const kind = ai.action.slice(10);
      if (chat.pending) { chat.pending.kind = kind; return offer(order, chat, chat.pending, lang); }
      if (chat.last) return switchOption(session, { orderId, kind });
      ai = { ...ai, wants: kind };
    }
  }

  const opening = safeOpening(ai.opening, lang);
  if (opening.blocked) d.checks.push({ label: 'Reply check', detail: 'AI sentence blocked, safe sentence used', result: 'ok' });
  chat.slip = { ...meta, route: d.route, reason: d.reason, checks: d.checks, amount: d.amount, items: d.items };
  const keys = ai.intent === 'billing_error' ? ['coupon'] : d.items;

  switch (d.route) {
    case 'refuse': post(chat, 'ai', say('refuse', lang)); break;
    case 'ask': chat.tries++; post(chat, 'ai', say(d.reason === 'item' ? 'ask_item' : 'ask_problem', lang), d.reason === 'item' ? { card: { type: 'pick' } } : {}); break;
    case 'info': post(chat, 'ai', say(d.reason, lang, { late: order.lateMinutes, eta: order.etaMinutes })); break;
    case 'person': {
      const t = handOver(session, order, chat, d, clean.text, ai);
      chat.slip.ticket = t.id;
      const key = d.reason === 'safety' ? 'person_safety' : d.reason === 'unsure' ? 'person_unsure' : 'person';
      const lead = ['safety', 'asked'].includes(d.reason) ? '' : opening.text + ' ';
      post(chat, 'ai', lead + say(key, lang), { card: { type: 'person', ticket: t.id, desk: d.desk } });
      break;
    }
    default: {
      chat.tries = 0;
      const o = { id: uid(), keys, amount: d.amount, policy: d.policy.title, kind: ai.wants === 'replacement' && keys[0] !== 'coupon' ? 'replacement' : 'refund', needsPhoto: d.route === 'photo' };
      const swapped = o.kind === 'replacement' && !inStock(order, keys);
      if (d.route === 'auto' && !swapped) complete(order, chat, o, lang, opening.text);
      else {
        // A customer who asked for a replacement we cannot send must agree to the refund first.
        if (swapped && d.route === 'auto') chat.slip = { ...chat.slip, route: 'confirm', checks: [...d.checks, { label: 'Stock', detail: 'Out of stock, so a refund is offered', result: 'ask' }] };
        offer(order, chat, o, lang, opening.text);
      }
    }
  }
  return session;
}

function offer(order, chat, o, lang, lead = '') {
  const what = names(order, o.keys);
  let text = lead ? lead + ' ' : '';
  if (o.keys[0] === 'coupon') o.kind = 'refund';
  if (o.kind === 'replacement' && !inStock(order, o.keys)) { text += say('no_stock', lang, { what }) + ' '; o.kind = 'refund'; }
  chat.pending = o;
  if (o.needsPhoto) post(chat, 'ai', text + say('photo', lang, { what, amount: o.amount }), { card: { type: 'photo', offerId: o.id } });
  else {
    const key = o.keys[0] === 'coupon' ? 'confirm_coupon' : o.kind === 'refund' ? 'confirm_refund' : 'confirm_replacement';
    post(chat, 'ai', text + say(key, lang, { what, amount: o.amount, code: order.coupon?.code }), { card: { type: 'offer', offerId: o.id, kind: o.kind, what, amount: o.amount } });
  }
}

function complete(order, chat, o, lang, lead = '') {
  if (!pay(order, chat, o.keys, o.kind, 'ai')) return false;
  const what = names(order, o.keys), coupon = o.keys[0] === 'coupon';
  chat.pending = null; chat.last = { keys: o.keys, kind: o.kind, amount: o.amount, switched: false };
  const key = coupon ? 'coupon' : o.kind === 'refund' ? 'refunded' : 'replaced';
  const text = [lead, say(key, lang, { what, amount: o.amount, code: order.coupon?.code }), say('basis', lang, { order: order.id, policy: o.policy })].filter(Boolean).join(' ');
  post(chat, 'ai', text, { feedback: null, card: { type: 'done', kind: o.kind, what, amount: o.amount, canSwitch: !coupon && (o.kind === 'replacement' || inStock(order, o.keys)) } });
  if (chat.slip) chat.slip.done = { kind: o.kind, amount: o.amount };
  return true;
}

export function answerOffer(session, { orderId, yes, offerId }) {
  const { order, chat } = open(session, orderId);
  const o = chat.pending;
  if (!o || o.id !== offerId) return session; // second tap or old button: nothing happens
  if (!yes) { chat.pending = null; post(chat, 'ai', say('declined', chat.lang)); return session; }
  if (o.needsPhoto) return session;
  complete(order, chat, o, chat.lang);
  return session;
}

export function addPhoto(session, { orderId, offerId }) {
  const { order, chat } = open(session, orderId);
  const o = chat.pending;
  if (!o || o.id !== offerId || !o.needsPhoto) return session;
  o.needsPhoto = false; o.id = uid();
  post(chat, 'user', 'Sample photo added', { photo: true });
  chat.slip?.checks.push({ label: 'Photo', detail: 'Added and saved with the case', result: 'ok' });
  offer(order, chat, o, chat.lang);
  return session;
}

export function switchOption(session, { orderId, kind }) {
  const { order, chat } = open(session, orderId);
  const l = chat.last;
  if (!l || l.keys[0] === 'coupon' || !['refund', 'replacement'].includes(kind) || chat.ticket) return session;
  const what = names(order, l.keys);
  if (l.kind === kind) return session;
  if (l.switched) return askPerson(session, { orderId });
  if (kind === 'replacement' && !inStock(order, l.keys)) { post(chat, 'ai', say('no_stock', chat.lang, { what })); return session; }
  for (const k of l.keys) chat.ledger[k].kind = kind; // same entry changes type, so value is never given twice
  l.kind = kind; l.switched = true;
  if (chat.slip) chat.slip.done = { kind, amount: l.amount };
  post(chat, 'ai', say(`switched_${kind}`, chat.lang, { what, amount: l.amount }), { feedback: null, card: { type: 'done', kind, what, amount: l.amount, canSwitch: false } });
  return session;
}

export function askPerson(session, { orderId }) {
  const { order, chat } = open(session, orderId);
  if (chat.ticket) return session;
  const checks = [{ label: 'Asked for a person', detail: 'Yes', result: 'stop' }];
  const lastUser = [...chat.messages].reverse().find(m => m.from === 'user' && !m.photo);
  const d = { reason: 'asked', items: chat.pending?.keys.filter(k => k !== 'coupon') ?? [], amount: chat.pending?.amount ?? 0, policy: null, checks, desk: { team: 'Support agent', target: 'pick up within 60 seconds' } };
  const t = handOver(session, order, chat, d, lastUser?.text ?? 'No message yet', null);
  chat.slip = { route: 'person', reason: 'asked', checks, amount: d.amount, ticket: t.id };
  post(chat, 'ai', say('person', chat.lang), { card: { type: 'person', ticket: t.id, desk: d.desk } });
  return session;
}

export function rate(session, { orderId, messageId, good, why }) {
  const { chat } = open(session, orderId);
  const m = chat.messages.find(x => x.id === messageId && 'feedback' in x);
  if (m) m.feedback = { good: Boolean(good), why: ['Wrong answer', "Didn't understand me", 'Other'].includes(why) ? why : null };
  return session;
}

export function agentAct(session, { ticketId, act, text, items }) {
  const t = session.tickets.find(x => x.id === ticketId && x.open);
  if (!t) return session;
  const { order, chat } = open(session, t.orderId);
  if (act === 'reply') {
    const clean = hidePersonalData(String(text ?? '').trim().slice(0, MAX_TEXT)).text;
    if (clean) post(chat, 'agent', clean);
    return session;
  }
  if (act === 'refund' || act === 'replacement') {
    const keys = (Array.isArray(items) ? items : []).filter(k => order.items.some(i => i.id === k));
    if (!keys.length) throw new BadRequest('Choose at least one item');
    if (act === 'replacement' && !inStock(order, keys)) throw new BadRequest('That item is out of stock');
    if (!pay(order, chat, keys, act, 'agent')) throw new BadRequest('Already refunded or replaced once');
    const what = names(order, keys), amount = keys.reduce((s, k) => s + cost(order, k), 0);
    post(chat, 'agent', act === 'refund' ? `I have checked this and refunded ₹${amount} for ${what} to your wallet.` : `I have checked this and placed a free replacement for ${what}.`,
      { card: { type: 'done', kind: act, what, amount, canSwitch: false } });
    t.result = act;
  } else if (act === 'close') {
    post(chat, 'agent', 'I have closed this case without a refund. Write here if you need more help.');
    t.result = 'closed';
  } else throw new BadRequest('Unknown action');
  t.open = false; chat.ticket = null; chat.last = null;
  return session;
}
