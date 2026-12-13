export const LETTERS = ['B', 'I', 'N', 'G', 'O'];
export const letterOf = (n) => LETTERS[Math.min(4, Math.floor((n - 1) / 15))];
export const BALL_COLORS = [
  { bg: '#C8261E', fg: '#F2EAD3' }, // B
  { bg: '#F5C518', fg: '#0B2A1F' }, // I
  { bg: '#247A44', fg: '#F2EAD3' }, // N
  { bg: '#6FA8F0', fg: '#0B2A1F' }, // G
  { bg: '#C8261E', fg: '#F2EAD3' }, // O
];
export const colorOf = (n) => BALL_COLORS[Math.min(4, Math.floor((n - 1) / 15))];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Tempos (ms) da revelação de cada número, em 3 etapas:
 *  1. spin   — o globo gira e a bola ainda é um mistério
 *  2. letter — a bola sai e mostra só a letra (B, I, N, G ou O)
 *  3. number — o número é revelado
 * Depois disso o número entra no histórico e nas cartelas.
 */
export const REVEAL = {
  host:   { spin: 3200, letter: 1300, number: 1200 },
  player: { spin: 3000, letter: 1300, number: 1900 },
};

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };

export const store = {
  player: (code) => read(`natal-bingo:player:${code}`),
  setPlayer: (code, v) => { write(`natal-bingo:player:${code}`, v); if (v) write('natal-bingo:last', { role: 'player', code }); },
  host: (code) => read(`natal-bingo:host:${code}`),
  setHost: (code, v) => { write(`natal-bingo:host:${code}`, v); if (v) write('natal-bingo:last', { role: 'host', code }); },
  last: () => read('natal-bingo:last'),
  clearLast: () => write('natal-bingo:last', null),
};

export const roomLink = (code) => `${location.origin}/?sala=${code}`;
export const hostLink = (code, token) => `${location.origin}/?anfitriao=${code}#k=${token}`;

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* */ }
    t.remove(); return ok;
  }
}
