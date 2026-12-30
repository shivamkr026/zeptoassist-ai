import { getStore } from '@netlify/blobs';
import { handle } from '../../lib/api.mjs';
import { geminiReader } from '../../lib/understand.mjs';

function blobStore() {
  const s = getStore({ name: 'chats', consistency: 'strong' });
  return {
    async load(id) { const r = await s.getWithMetadata(id, { type: 'json' }); return r && r.data ? { data: r.data, etag: r.etag } : null; },
    async create(id, data) { await s.setJSON(id, data, { onlyIfNew: true }); },
    async save(id, data, etag) { return (await s.setJSON(id, data, { onlyIfMatch: etag })).modified; },
    async remove(id) { await s.delete(id); },
  };
}

export default request => handle(request, {
  store: blobStore(),
  reader: geminiReader({ key: process.env.GEMINI_KEY }),
  mode: process.env.GEMINI_KEY ? 'ai' : 'no_key',
});

export const config = {
  path: '/api/*',
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
