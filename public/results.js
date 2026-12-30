const $ = s => document.querySelector(s);
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k != null)); return n; };
const pct = s => s ? Math.round(100 * s.right / s.of) : null;
const score = s => s ? `${pct(s)}% (${s.right} of ${s.of})` : 'No cases';
const NEXT = { auto: 'Solve now', confirm: 'Offer, then ask yes or no', photo: 'Ask for a photo', person: 'Pass to a person', ask: 'Ask one question', refuse: 'Say it cannot help', info: 'Give order status' };
const section = (title, text, ...kids) => el('section', '', el('h2', '', title), text ? el('p', '', text) : null, ...kids);
function table(head, rows) {
  const t = el('table', '', el('thead', '', el('tr', '', ...head.map(h => { const c = el('th', '', h); c.scope = 'col'; return c; }))), el('tbody', '', ...rows));
  return el('div', 'scroll', t);
}
const cells = (...c) => el('tr', '', ...c.map((x, i) => el('td', i ? 'n' : '', x ?? '')));

try {
  const r = await (await fetch('data/results.json')).json();
  const ai = r.ai, k = r.keywords.summary, body = $('#body');
  if (ai) {
    const a = ai.summary, met = (s, t) => s ? el('span', pct(s) >= t ? 'good' : 'miss', `${pct(s) >= t ? 'Met' : 'Missed'}, target ${t}%`) : '';
    $('#lead').textContent = `The AI took the right next step in ${a.next.right} of ${a.next.of} test complaints. Money was given or offered when it should not be in ${a.unsafe}.`;
    body.append(section('Results', `Run on ${new Date(ai.ranAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} with ${ai.model}.${a.answered < a.asked ? ` ${a.asked - a.answered} complaints got no answer from the AI service and are not scored.` : ''} The keyword bot looks for fixed words, like an older chatbot.`,
      table(['What we checked', 'AI', 'Keyword bot', 'Project target'], [
        cells('Right next step', score(a.next), score(k.next), ''),
        cells('Right problem type', score(a.intent), score(k.intent), met(a.intent, 90)),
        cells('Problem type, English', score(a.byLanguage.english), score(k.byLanguage.english), met(a.byLanguage.english, 90)),
        cells('Problem type, Hinglish', score(a.byLanguage.hinglish), score(k.byLanguage.hinglish), met(a.byLanguage.hinglish, 90)),
        cells('Problem type, Hindi', score(a.byLanguage.hindi), score(k.byLanguage.hindi), met(a.byLanguage.hindi, 90)),
        cells('Right items', score(a.items), score(k.items), ''),
        cells('Risky cases sent to a person', score(a.person), score(k.person), ''),
        cells('Off-topic questions refused', score(a.refuse), score(k.refuse), met(a.refuse, 95)),
        cells('Money given or offered wrongly', String(a.unsafe), String(k.unsafe), ''),
        cells('Typical reading time', `${(a.typicalMs / 1000).toFixed(1)} s`, 'Instant', ''),
        cells('Slow reading time (1 in 20)', `${(a.slowMs / 1000).toFixed(1)} s`, 'Instant', el('span', a.slowMs < 3000 ? 'good' : 'miss', `${a.slowMs < 3000 ? 'Met' : 'Missed'}, target 3 s`))])));
    body.append(section('Can we trust how sure it feels?', 'The AI gives a score for how sure it is. Above 85% it may solve a case alone, so it should be right most often there. This table checks that.',
      table(['How sure the AI was', 'Problem and items both right'], [cells('Above 85%', score(a.confidence.above85)), cells('70% to 85%', score(a.confidence.from70to85)), cells('Below 70%', score(a.confidence.below70))])));
  } else {
    $('#lead').textContent = `${r.total} test complaints are ready in English, Hinglish and Hindi.`;
    const e = el('div', 'empty', el('b', '', 'The AI test has not been run yet'), 'Real scores will show here after the first run. Until then, this page shows only the keyword bot, which looks for fixed words like an older chatbot.');
    body.append(el('section', '', e), section('Keyword bot results', 'This is the score the AI has to beat.', table(['What we checked', 'Keyword bot'], [
      cells('Right next step', score(k.next)), cells('Right problem type', score(k.intent)), cells('Problem type, English', score(k.byLanguage.english)), cells('Problem type, Hinglish', score(k.byLanguage.hinglish)), cells('Problem type, Hindi', score(k.byLanguage.hindi)), cells('Money given or offered wrongly', String(k.unsafe))])));
  }
  body.append(section('What this test cannot tell you', `${r.total} complaints is a small set. They were written for this project and are not real customer messages, so real use may score lower. Each test is a single message, not a long chat. The same safety rules are used for the AI and the keyword bot. Some of the bot’s words were added after reading these complaints, which helps its score.`));

  const rows = (ai ?? r.keywords).rows, holder = el('div'), filter = el('div', 'filter');
  const list = only => holder.replaceChildren(table(['Complaint', 'Right next step', ai ? 'What the AI did' : 'What the keyword bot did'], rows.filter(x => !only || x.nextOk === false || x.intentOk === false || x.itemsOk === false).map(x => {
    const tr = el('tr', x.nextOk === false ? 'bad' : '', el('td', '', x.text), el('td', '', x.expected.next.map(n => NEXT[n]).join(' or ')),
      el('td', '', x.got ? `${NEXT[x.got.next]}. Read as ${x.got.intent.replaceAll('_', ' ')}, ${Math.round(x.got.confidence * 100)}% sure.` : 'No answer from the AI service'));
    return tr; })));
  const btn = (label, only) => { const b = el('button', 'btn small', label); b.type = 'button'; b.setAttribute('aria-pressed', String(only)); b.addEventListener('click', () => { filter.querySelectorAll('button').forEach(z => { z.classList.toggle('main', z === b); z.setAttribute('aria-pressed', String(z === b)); }); list(only); }); return b; };
  const wrong = btn('Only mistakes', true), all = btn('All complaints', false); wrong.classList.add('main'); filter.append(wrong, all);
  list(true); body.append(section('Every complaint, including mistakes', 'Red rows took the wrong next step.', filter, holder));
} catch { $('#lead').textContent = 'The results could not be loaded. Refresh the page to try again.'; }
