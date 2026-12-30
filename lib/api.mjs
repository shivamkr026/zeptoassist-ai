// The web entry point. Works the same on Netlify and on your own computer.
import { ORDERS } from './data.mjs';
import * as chat from './engine.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DAY = 24 * 60 * 60 * 1000;

/** Save only if nobody else saved first. If they did, load again and redo. This stops double refunds. */
async function change(store, id, fn) {
  for (let i = 0; i < 6; i++) {
    const found = await store.load(id);
    if (!found) return null;
    const next = fn(found.data) ?? found.data;
    if (await store.save(id, next, found.etag)) return next;
    await new Promise(r => setTimeout(r, 40 * (i + 1) + Math.random() * 60));
  }
  throw new Error('busy');
}

export async function handle(request, { store, reader, mode }) {
  const path = new URL(request.url).pathname.replace(/\/$/, '');
  try {
    if (request.method === 'GET' && path === '/api/start') return json({ orders: Object.values(ORDERS), mode });
    if (request.method !== 'POST') return json({ error: 'Not found' }, 404);
    if (Number(request.headers.get('content-length')) > 5000) return json({ error: 'Message is too long' }, 413);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'Bad request' }, 400);

    if (path === '/api/session') {
      const s = chat.newSession();
      await store.create(s.id, s);
      return json({ session: s });
    }
    const id = body.sessionId;
    if (typeof id !== 'string' || !ID.test(id)) return json({ error: 'Bad request' }, 400);
    if (path === '/api/end') { await store.remove(id); return json({ ended: true }); }

    const found = await store.load(id);
    if (!found || Date.now() - found.data.createdAt > DAY) return json({ error: 'This chat has ended', ended: true }, 410);

    let done;
    if (path === '/api/message') {
      const now = body.restart === true ? await change(store, id, s => chat.restartOrder(s, body)) : found.data;
      if (!now) return json({ error: 'This chat has ended', ended: true }, 410);
      const read = await chat.readMessage(now, body, reader);
      if (read.error) console.warn('AI unavailable:', read.error);
      done = await change(store, id, s => chat.applyMessage(s, body, read));
    } else {
      const acts = { '/api/answer': chat.answerOffer, '/api/photo': chat.addPhoto, '/api/switch': chat.switchOption,
        '/api/person': chat.askPerson, '/api/rate': chat.rate, '/api/agent': chat.agentAct };
      if (!Object.hasOwn(acts, path)) return json({ error: 'Not found' }, 404);
      done = await change(store, id, s => acts[path](s, body));
    }
    return done ? json({ session: done }) : json({ error: 'This chat has ended', ended: true }, 410);
  } catch (e) {
    if (e instanceof chat.BadRequest) return json({ error: e.message }, 400);
    console.error('api error:', e.message);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
