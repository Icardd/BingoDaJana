import crypto from 'node:crypto';

// Colunas tradicionais: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75
export const RANGES = [[1, 15], [16, 30], [31, 45], [46, 60], [61, 75]];
export const ALL_NUMBERS = Array.from({ length: 75 }, (_, i) => i + 1);
const LETTERS = ['B', 'I', 'N', 'G', 'O'];

const randInt = (min, max) => crypto.randomInt(min, max + 1); // inclusivo

function pick(count, [lo, hi]) {
  const pool = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const out = [];
  while (out.length < count) out.push(pool.splice(randInt(0, pool.length - 1), 1)[0]);
  return out;
}

/** Cartela 5x5: card[linha][coluna]. O centro (LIVRE) é 0. */
export function generateCard() {
  const cols = RANGES.map((r) => pick(5, r));
  const card = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => cols[c][r]));
  card[2][2] = 0;
  return card;
}

export function isValidCard(card) {
  if (!Array.isArray(card) || card.length !== 5) return false;
  const seen = new Set();
  for (let r = 0; r < 5; r++) {
    if (!Array.isArray(card[r]) || card[r].length !== 5) return false;
    for (let c = 0; c < 5; c++) {
      const n = card[r][c];
      if (r === 2 && c === 2) { if (n !== 0) return false; continue; }
      if (!Number.isInteger(n) || n < RANGES[c][0] || n > RANGES[c][1] || seen.has(n)) return false;
      seen.add(n);
    }
  }
  return true;
}

export function cardNumbers(card) {
  return card.flat().filter((n) => n > 0);
}

function allLines() {
  const lines = [];
  for (let r = 0; r < 5; r++) lines.push({ name: `Linha ${r + 1}`, cells: [0, 1, 2, 3, 4].map((c) => [r, c]) });
  for (let c = 0; c < 5; c++) lines.push({ name: `Coluna ${LETTERS[c]}`, cells: [0, 1, 2, 3, 4].map((r) => [r, c]) });
  lines.push({ name: 'Diagonal ↘', cells: [0, 1, 2, 3, 4].map((i) => [i, i]) });
  lines.push({ name: 'Diagonal ↙', cells: [0, 1, 2, 3, 4].map((i) => [i, 4 - i]) });
  return lines;
}
const FULL = { name: 'Cartela cheia', cells: Array.from({ length: 25 }, (_, i) => [Math.floor(i / 5), i % 5]) };

/**
 * Confere a cartela ORIGINAL contra os números realmente sorteados
 * (as marcações do participante não entram na conta). O centro LIVRE conta como preenchido.
 * mode: 'line' (linha, coluna ou diagonal) | 'full' (cartela cheia)
 */
export function checkBingo(card, drawn, mode) {
  const drawnSet = drawn instanceof Set ? drawn : new Set(drawn);
  const done = (r, c) => (r === 2 && c === 2) || drawnSet.has(card[r][c]);
  const candidates = mode === 'full' ? [FULL] : allLines();
  let bestMissing = 25;
  for (const line of candidates) {
    const missing = line.cells.filter(([r, c]) => !done(r, c)).length;
    if (missing === 0) return { valid: true, pattern: line.name, cells: line.cells, missing: 0 };
    bestMissing = Math.min(bestMissing, missing);
  }
  return { valid: false, pattern: null, cells: [], missing: bestMissing };
}
