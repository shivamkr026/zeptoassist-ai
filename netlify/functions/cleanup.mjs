// Runs once a day and deletes chats older than 24 hours.
import { getStore } from '@netlify/blobs';

export default async () => {
  const store = getStore({ name: 'chats', consistency: 'strong' });
  const { blobs } = await store.list();
  let deleted = 0;
  for (const { key } of blobs) {
    const s = await store.get(key, { type: 'json' });
    if (!s || Date.now() - s.createdAt > 24 * 60 * 60 * 1000) { await store.delete(key); deleted++; }
  }
  console.log(`cleanup: deleted ${deleted} old chats`);
};

export const config = { schedule: '@daily' };
