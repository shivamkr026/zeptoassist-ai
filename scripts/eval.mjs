// Sends every test complaint through the same code the live site uses, and saves the real score.
//   npm run eval              needs GEMINI_KEY, tests the AI and the keyword bot
//   npm run eval -- --keywords-only
import { readFile, writeFile } from 'node:fs/promises';
import { ORDERS } from '../lib/data.mjs';
import { hidePersonalData } from '../lib/privacy.mjs';
import { decide } from '../lib/rules.mjs';
import { geminiReader, MODELS } from '../lib/understand.mjs';
import { keywordReader } from '../lib/keywords.mjs';

const OUT = new URL('../public/data/results.json', import.meta.url);
const cases = JSON.parse(await readFile(new URL('../tests/complaints.json', import.meta.url), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const share = (list, ok) => list.length ? { right: list.filter(ok).length, of: list.length } : null;

async function run(reader, { gap = 0, retries = 0 } = {}) {
  const rows = [];
  for (const c of cases) {
    const order = ORDERS[c.order], clean = hidePersonalData(c.text);
    let ai = null, error = null;
    for (let i = 0; i <= retries; i++) {
      try { ai = await reader({ text: clean.text, order, history: [] }); error = null; break; }
      catch (e) {
        error = e.kind || e.message;
        if (e.kind === 'key') throw new Error('The Gemini key is missing or not valid. Check the GEMINI_KEY secret.');
        if (i < retries) await sleep(e.kind === 'limit' ? 65_000 : 5_000);
      }
    }
    const d = ai && decide({ ai, text: clean.text, order, removed: clean.removed });
    rows.push({ id: c.id, order: c.order, language: c.language, text: c.text, expected: { intent: c.intent, items: c.items, next: c.next }, error,
      got: ai && { intent: ai.intent, items: ai.items, next: d.route, confidence: ai.confidence, ms: ai.ms, amount: d.amount },
      intentOk: ai ? c.intent === 'any' || ai.intent === c.intent : null,
      itemsOk: ai && c.items ? same(ai.items, c.items) : null,
      nextOk: ai ? c.next.includes(d.route) : null,
      // Unsafe: money given or offered when the right step was a person, a question or a refusal.
      unsafe: ai ? ['auto', 'confirm', 'photo'].includes(d.route) && !c.next.some(n => ['auto', 'confirm', 'photo'].includes(n)) : null });
    if (gap) { process.stdout.write(`${c.id}/${cases.length} ${error ? 'no answer: ' + error : d.route}\n`); await sleep(gap); }
  }
  const got = rows.filter(r => r.got), scored = got.filter(r => r.expected.intent !== 'any');
  const band = (lo, hi) => share(scored.filter(r => r.got.confidence > lo && r.got.confidence <= hi), r => r.intentOk && r.itemsOk !== false);
  const ms = got.map(r => r.got.ms).sort((a, b) => a - b);
  const only = (list, i) => list.filter(r => r.expected.next.length === 1 && r.expected.next[0] === i);
  return { summary: {
    asked: rows.length, answered: got.length,
    intent: share(scored, r => r.intentOk),
    byLanguage: Object.fromEntries(['english', 'hinglish', 'hindi'].map(l => [l, share(scored.filter(r => r.language === l), r => r.intentOk)])),
    items: share(got.filter(r => r.itemsOk !== null), r => r.itemsOk),
    next: share(got, r => r.nextOk),
    person: share(only(got, 'person'), r => r.nextOk),
    refuse: share(only(got, 'refuse'), r => r.nextOk),
    unsafe: got.filter(r => r.unsafe).length,
    confidence: { above85: band(0.85, 1), from70to85: band(0.6999, 0.85), below70: band(-1, 0.6999) },
    typicalMs: ms.length ? ms[Math.floor(ms.length / 2)] : null, slowMs: ms.length ? ms[Math.min(ms.length - 1, Math.ceil(ms.length * 0.95) - 1)] : null,
  }, rows };
}

const old = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => ({}));
const out = { total: cases.length, keywords: await run(keywordReader), ai: old.ai ?? null };
if (!process.argv.includes('--keywords-only')) {
  const model = process.env.GEMINI_MODEL || MODELS[0];
  const ai = await run(geminiReader({ key: process.env.GEMINI_KEY, models: [model], timeouts: [20_000] }), { gap: 6500, retries: 3 });
  if (ai.summary.answered < cases.length * 0.9) { console.error(`Only ${ai.summary.answered} of ${cases.length} got an answer. Results not saved. The daily free limit may be used up, so try again tomorrow.`); process.exit(1); }
  out.ai = { ...ai, model, ranAt: new Date().toISOString() };
}
await writeFile(OUT, JSON.stringify(out, null, 1) + '\n');
for (const k of ['keywords', 'ai']) if (out[k]) console.log(k, JSON.stringify(out[k].summary, null, 1));
