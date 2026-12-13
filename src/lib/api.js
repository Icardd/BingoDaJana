export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data || {}; }
}

export async function api(action, payload = {}) {
  let res;
  try {
    res = await fetch('/api/game', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch {
    throw new ApiError('Sem conexão. Verifique sua internet.', 0);
  }
  let data = {};
  try { data = await res.json(); } catch { /* resposta vazia */ }
  if (!res.ok) throw new ApiError(data.error || 'Algo deu errado. Tente de novo.', res.status, data);
  return data;
}
