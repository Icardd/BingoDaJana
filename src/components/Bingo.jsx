import { LETTERS, colorOf, BALL_COLORS } from '../lib/util.js';
import { Tree } from './Art.jsx';

export function Ball({ n, size = 84, pop = false, letter = true, hideNumber = false, revealNumber = false }) {
  const c = colorOf(n);
  const L = LETTERS[Math.min(4, Math.floor((n - 1) / 15))];
  const lsize = hideNumber ? size * 0.4 : size * 0.2;
  return (
    <div className={`ball ${pop ? 'pop' : ''}`} style={{ width: size, height: size, background: c.bg, color: c.fg }}>
      {letter && <span className="ball-l" style={{ fontSize: lsize }}>{L}</span>}
      {hideNumber
        ? <span className="ball-n ball-q" style={{ fontSize: size * 0.3 }} aria-hidden="true">?</span>
        : <span className={`ball-n ${revealNumber ? 'reveal' : ''}`} style={{ fontSize: size * (letter ? 0.42 : 0.5) }}>{n}</span>}
    </div>
  );
}

export function LetterRow() {
  return (
    <div className="letters">
      {LETTERS.map((l, i) => (
        <div key={l} className="letter" style={{ background: BALL_COLORS[i].bg, color: BALL_COLORS[i].fg }}>{l}</div>
      ))}
    </div>
  );
}

/**
 * Cartela 5x5.
 * - drawn: Set de números sorteados (destaque “saiu!”)
 * - marks: Set de números marcados pelo participante
 * - winCells: [[r,c]] destacadas como combinação vencedora
 */
export function Card({ card, drawn, marks, onToggle, winCells }) {
  const win = new Set((winCells || []).map(([r, c]) => `${r},${c}`));
  return (
    <div className="card-panel dots">
      <LetterRow />
      <div className="card-grid">
        {card.map((row, r) => row.map((n, c) => {
          if (n === 0) return <div key={`${r}${c}`} className="cell free"><Tree width="62%" /><span>LIVRE</span></div>;
          const isDrawn = drawn.has(n);
          const isMarked = marks.has(n);
          const cls = ['cell', isDrawn && 'drawn', isMarked && 'marked', isMarked && !isDrawn && 'wrong', win.has(`${r},${c}`) && 'win'].filter(Boolean).join(' ');
          return (
            <button key={`${r}${c}`} type="button" className={cls} disabled={!onToggle} onClick={() => onToggle?.(n)}
              aria-pressed={isMarked} aria-label={`${n}${isDrawn ? ', já sorteado' : ''}${isMarked ? ', marcado' : ''}`}>
              {n}
              {isMarked && !isDrawn && <b className="q" title="Esse número ainda não saiu">?</b>}
            </button>
          );
        }))}
      </div>
    </div>
  );
}

/** Painel 1–75 com tudo que já saiu */
export function Board({ drawn, last }) {
  return (
    <div className="board">
      {LETTERS.map((l, row) => (
        <div key={l} className="board-row">
          <div className="board-l" style={{ background: BALL_COLORS[row].bg, color: BALL_COLORS[row].fg }}>{l}</div>
          {Array.from({ length: 15 }, (_, i) => row * 15 + i + 1).map((n) => (
            <div key={n} className={`board-n ${drawn.has(n) ? 'on' : ''} ${n === last ? 'last' : ''}`}
              style={drawn.has(n) ? { background: BALL_COLORS[row].bg, color: BALL_COLORS[row].fg } : undefined}>{n}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
