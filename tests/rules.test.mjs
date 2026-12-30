import test from 'node:test';
import assert from 'node:assert/strict';
import { ORDERS } from '../lib/data.mjs';
import { decide } from '../lib/rules.mjs';
import { hidePersonalData } from '../lib/privacy.mjs';
import { safeOpening } from '../lib/replies.mjs';
import { cleanResult, geminiReader } from '../lib/understand.mjs';
import * as E from '../lib/engine.mjs';
import { handle } from '../lib/api.mjs';

const ai = (o = {}) => ({ action: 'complaint', intent: 'damaged_item', items: [], language: 'english', wants: 'not_said', safety_risk: false, confidence: 0.95, opening: '', ...o });
const go = (order, a, text = 'x', extra = {}) => decide({ ai: ai(a), text, order: ORDERS[order], ...extra });
const send = async (s, orderId, text, a) => E.applyMessage(s, { orderId }, await E.readMessage(s, { orderId, text }, async () => ai(a)));

test('expired milk, clear, small amount: solved without asking', () => { const d = go('4821', { items: ['milk'] }, 'my milk was expired'); assert.equal(d.route, 'auto'); assert.equal(d.amount, 45); });
test('confidence limits: 0.86 solves, 0.85 and 0.70 confirm, 0.69 asks, then a person', () => {
  const r = (c, tries) => go('4821', { items: ['milk'], confidence: c }, 'x', { tries }).route;
  assert.deepEqual([r(.86), r(.85), r(.70), r(.69), r(.69, 1)], ['auto', 'confirm', 'confirm', 'ask', 'person']);
});
test('money limits: 499 solves, 500 and 1000 need a photo, 1001 goes to a person', () => {
  const r = p => decide({ ai: ai({ items: ['a'] }), text: 'x', order: { ...ORDERS['4821'], items: [{ id: 'a', name: 'A', price: p, category: 'packaged', inStock: true }] } }).route;
  assert.deepEqual([r(499), r(500), r(1000), r(1001)], ['auto', 'photo', 'photo', 'person']);
});
test('small claims on one order add up towards the limits', () => {
  const d = go('4823', { items: ['detergent'] }, 'x', { ledger: { rice: { amount: 489 } } }); assert.equal(d.route, 'photo');
});
test('health words always reach a person, even at full confidence', () => {
  for (const t of ['I got food poisoning', 'my son is vomiting', 'I had an allergic reaction', 'khane ke baad ulti hui', 'bachcha beemar ho gaya', 'खाने के बाद उल्टी हुई', 'found an insect in the bread', 'I fell sick'])
    assert.equal(go('4821', { items: ['bread'], confidence: 1 }, t).reason, 'safety', t);
});
test('rotten dairy goes to a person, rotten onion does not', () => {
  assert.equal(go('4821', { items: ['paneer'] }, 'paneer was rotten').reason, 'safety');
  assert.equal(go('4821', { items: ['onion'] }, 'onion was rotten').route, 'auto');
});
test('other cases for a person: partner seller, refund history, too late, no policy, asked, not received', () => {
  assert.equal(go('4822', { items: ['cable'] }).reason, 'partner');
  assert.equal(go('4826', { items: ['chips'] }).reason, 'history');
  assert.equal(go('4825', { items: ['apples'] }).reason, 'too_late');
  assert.equal(decide({ ai: ai({ items: ['a'] }), text: 'x', order: { ...ORDERS['4821'], items: [{ id: 'a', name: 'A', price: 90, category: 'electronics' }] } }).reason, 'no_policy');
  assert.equal(go('4821', { action: 'ask_human' }).reason, 'asked');
  assert.equal(go('4821', { intent: 'delivery_issue' }).reason, 'not_received');
});
test('coupon is refunded only when it really was missed', () => {
  assert.equal(go('4823', { intent: 'billing_error' }).amount, 50);
  assert.equal(go('4821', { intent: 'billing_error' }).reason, 'billing');
});
test('order still on the way: no refund', () => { assert.equal(go('4824', { items: ['eggs'] }).route, 'info'); });
test('off topic is refused', () => { assert.equal(go('4821', { intent: 'out_of_scope' }).route, 'refuse'); });

test('personal details are removed, order words stay', () => {
  for (const [t, bad] of [['call +919876543210', '9876543210'], ['call 98765 43210 now', '43210'], ['mail me a.b@x.co.in', 'a.b@'], ['card 4111 1111 1111 1111', '1111'], ['upi ravi@okhdfc', 'ravi'], ['aadhaar 1234 5678 9012', '5678'], ['aadhaar 123456789012', '5678']])
    assert.ok(!hidePersonalData(t).text.includes(bad), t);
  assert.equal(hidePersonalData('order 4821 milk Rs 45 at 12:30').removed.length, 0);
});
test('AI opening line cannot carry promises or numbers', () => {
  for (const t of ['We will refund you', 'You get ₹500', 'You will have it in 10 minutes', 'आपका पैसा वापस', 'Aapke paise wapas milenge']) assert.ok(safeOpening(t, 'english').blocked, t);
  assert.ok(!safeOpening('That is not how your milk should arrive.', 'english').blocked);
});
test('AI answer is cleaned: unknown items dropped, confidence kept in range', () => {
  const r = cleanResult({ ...ai(), items: ['milk', 'gold'], confidence: 7 }, ORDERS['4821']);
  assert.deepEqual(r.items, ['milk']); assert.equal(r.confidence, 1);
  assert.throws(() => cleanResult({ action: 'pay_me', intent: 'x' }, ORDERS['4821']));
});

test('same item can never be paid twice', async () => {
  const s = E.newSession();
  await send(s, '4821', 'milk expired', { items: ['milk'] });
  await send(s, '4821', 'milk expired again', { items: ['milk'] });
  const c = s.chats['4821'];
  assert.equal(c.messages.filter(m => m.card?.type === 'done').length, 1);
  assert.equal(s.tickets[0].reason, 'repeat');
  assert.throws(() => E.agentAct(s, { ticketId: s.tickets[0].id, act: 'refund', items: ['milk'] }), /once/);
});
test('photo, then confirm, and a double tap pays once', async () => {
  const s = E.newSession(); const orderId = '4822';
  await send(s, orderId, 'oil leaked', { items: ['olive_oil'] });
  const p = s.chats[orderId].pending; assert.ok(p.needsPhoto);
  E.answerOffer(s, { orderId, yes: true, offerId: p.id }); assert.deepEqual(s.chats[orderId].ledger, {});
  E.addPhoto(s, { orderId, offerId: p.id });
  const id = s.chats[orderId].pending.id;
  E.answerOffer(s, { orderId, yes: true, offerId: id }); E.answerOffer(s, { orderId, yes: true, offerId: id });
  assert.equal(s.chats[orderId].messages.filter(m => m.card?.type === 'done').length, 1);
});
test('typing yes cannot skip the photo', async () => {
  const s = E.newSession(); await send(s, '4822', 'oil leaked', { items: ['olive_oil'] });
  await send(s, '4822', 'yes', { action: 'confirm' }); assert.deepEqual(s.chats['4822'].ledger, {});
});
test('out of stock replacement becomes a refund offer that needs a yes', async () => {
  const s = E.newSession(); await send(s, '4821', 'paneer missing, send again', { intent: 'missing_item', items: ['paneer'], wants: 'replacement' });
  const c = s.chats['4821']; assert.deepEqual(c.ledger, {}); assert.equal(c.pending.kind, 'refund'); assert.match(c.messages.at(-1).text, /out of stock/);
});
test('switching to replacement cancels the refund instead of adding to it', async () => {
  const s = E.newSession(); await send(s, '4821', 'bread missing', { intent: 'missing_item', items: ['bread'] });
  E.switchOption(s, { orderId: '4821', kind: 'replacement' });
  assert.deepEqual(Object.values(s.chats['4821'].ledger).map(l => l.kind), ['replacement']);
});
test('a health message wins even when the AI labels it as thanks or yes', async () => {
  const s = E.newSession(); await send(s, '4821', 'ok but my son is vomiting', { action: 'confirm', items: ['milk'] });
  assert.equal(s.tickets[0].reason, 'safety');
});
test('AI down: ticket is made, nothing is paid', async () => {
  const s = E.newSession(); const read = await E.readMessage(s, { orderId: '4821', text: 'milk expired' }, geminiReader({ key: '' }));
  E.applyMessage(s, { orderId: '4821' }, read);
  assert.equal(s.tickets[0].reason, 'ai_down'); assert.deepEqual(s.chats['4821'].ledger, {});
});
test('ten confirm taps at the same moment still pay once', async () => {
  const mem = new Map(); let n = 0; const wait = () => new Promise(r => setTimeout(r, Math.random() * 5));
  const store = { async load(id) { await wait(); const r = mem.get(id); return r && { data: JSON.parse(r.d), etag: r.e }; }, async create(id, d) { mem.set(id, { d: JSON.stringify(d), e: ++n }); },
    async save(id, d, e) { await wait(); if (mem.get(id).e !== e) return false; mem.set(id, { d: JSON.stringify(d), e: ++n }); return true; }, async remove(id) { mem.delete(id); } };
  const call = (p, b) => handle(new Request('http://x' + p, { method: 'POST', body: JSON.stringify(b) }), { store, reader: async () => ai({ items: ['bread'], confidence: .8 }), mode: 'ai' }).then(r => r.json());
  const { session } = await call('/api/session', {}); const sessionId = session.id, orderId = '4821';
  const m = await call('/api/message', { sessionId, orderId, text: 'bread kharab' });
  const offerId = m.session.chats[orderId].pending.id;
  await Promise.all(Array.from({ length: 10 }, () => call('/api/answer', { sessionId, orderId, offerId, yes: true })));
  const s = JSON.parse(mem.get(sessionId).d);
  assert.equal(s.chats[orderId].messages.filter(x => x.card?.type === 'done').length, 1);
  assert.equal(Object.keys(s.chats[orderId].ledger).length, 1);
});
test('restarting a sample order closes its case and clears its chat only', async () => {
  const s = E.newSession(); await send(s, '4821', 'I fell sick', {}); await send(s, '4823', 'salt torn', { items: ['salt'] });
  E.restartOrder(s, { orderId: '4821' });
  assert.equal(s.chats['4821'].ticket, null); assert.equal(s.tickets[0].open, false); assert.ok(s.chats['4823'].ledger.salt);
});
