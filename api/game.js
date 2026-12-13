import { handle } from './_lib/logic.js';
import { createSupabaseStore } from './_lib/store.js';

let store;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  try {
    store ||= createSupabaseStore();
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Servidor sem configuração do Supabase (veja o README).' });
  }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const { status, data } = await handle(store, body || {});
  res.status(status).json(data);
}
