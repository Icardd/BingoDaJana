import { useEffect } from 'react';
import { Ball, Card } from './Bingo.jsx';
import { letterOf } from '../lib/util.js';
import { Confetti, Snowman } from './Art.jsx';

export function NumberOverlay({ n, phase, onClose }) {
  const L = letterOf(n);
  const title = phase === 'spin' ? 'Sorteando' : phase === 'letter' ? `Letra ${L}…` : 'Saiu!';
  const sub = phase === 'spin' ? 'Misturando as bolinhas…' : phase === 'letter' ? 'E o número é…' : 'Procure na sua cartela e toque para marcar';
  return (
    <div className="num-overlay" onClick={onClose} role="status" aria-live="polite">
      <div className="num-card">
        <div className={`num-title ${phase === 'spin' ? 'is-spin' : ''}`}>
          {title}{phase === 'spin' && <span className="dots-anim" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>}
        </div>
        <div className="num-drop">
          {phase === 'spin'
            ? <div className="ball ball-empty shake" style={{ width: 170, height: 170 }}>?</div>
            : <Ball key={n} n={n} size={170} pop hideNumber={phase === 'letter'} revealNumber={phase === 'number'} />}
        </div>
        <div className="num-sub">{sub}</div>
      </div>
    </div>
  );
}

export function WinnerOverlay({ name, pattern, isMe, onClose, closeLabel = 'Continuar', children }) {
  return (
    <div className="win-overlay" role="alertdialog" aria-live="assertive">
      <Confetti />
      <div className="win-card">
        <Snowman width={92} className="win-snow" />
        <div className="win-title">{isMe ? 'É VOCÊ!' : 'BINGO!'}</div>
        <div className="win-name">{isMe ? 'Você fez BINGO! 🎉' : `${name} fez BINGO! 🎉`}</div>
        {pattern && <div className="win-pattern">{pattern}</div>}
        <div className="win-actions">
          {children}
          <button className="btn btn-green" onClick={onClose}>{closeLabel}</button>
        </div>
      </div>
    </div>
  );
}

/** Tela cheia para TODOS os participantes: alguém gritou BINGO e a cartela está sendo conferida. */
export function ClaimWatchOverlay({ name, isMe, mode }) {
  return (
    <div className="watch-overlay" role="alertdialog" aria-live="assertive" aria-label={`${name} gritou bingo`}>
      <div className="watch-card">
        <div className="watch-chip">⏸️ Partida pausada</div>
        <div className="watch-bell" aria-hidden="true">🔔</div>
        <div className="watch-who">{isMe ? 'Você' : name}</div>
        <div className="watch-shout">gritou BINGO!</div>
        <div className="watch-status">
          Validando a cartela<span className="dots-anim" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>
        </div>
        <p className="watch-sub">
          {isMe
            ? 'Segura o coração! O anfitrião está conferindo a sua cartela.'
            : 'O sorteio está parado até o anfitrião conferir. Aguarde um instante!'}
        </p>
        <div className="mode-pill on-dark">Valendo: {mode === 'full' ? 'cartela cheia' : 'linha, coluna ou diagonal'}</div>
      </div>
    </div>
  );
}

/** Tela cheia do ANFITRIÃO: mostra a cartela de quem gritou, o veredito do servidor e as duas saídas. */
export function ClaimReviewOverlay({ claim, cardData, drawn, busy, onConfirm, onResume }) {
  const valid = claim.status === 'valid';
  const alvo = claim.mode === 'full' ? 'a cartela cheia' : 'uma linha, coluna ou diagonal';
  const falta = claim.missing;
  return (
    <div className="review-overlay" role="alertdialog" aria-live="assertive" aria-label={`${claim.player_name} gritou bingo`}>
      <div className="review-inner">
        <div className="watch-chip">⏸️ Partida pausada para todos</div>
        <div className="review-title">🔔 {claim.player_name}<br /><span>gritou BINGO!</span></div>
        {cardData ? (
          <p className={`review-verdict verdict big ${claim.status}`}>
            {valid
              ? `✅ A cartela confere: ${claim.pattern}`
              : `❌ Ainda não completou ${alvo}${falta ? ` — faltam ${falta} número${falta > 1 ? 's' : ''} sorteado${falta > 1 ? 's' : ''}` : ''}`}
          </p>
        ) : <p className="review-verdict verdict">Carregando a cartela…</p>}
        {cardData && (
          <div className="review-card">
            <Card card={cardData.card} drawn={drawn} marks={new Set(cardData.marks)} winCells={valid ? claim.win_cells : null} />
            <p className="hint on-dark">Verde: número sorteado. Amarelo: marcado pelo participante. “?” = marcado, mas ainda não saiu. O servidor confere só pelos números realmente sorteados.</p>
          </div>
        )}
        <div className="review-actions">
          {valid && <button className="btn btn-yellow btn-xl" disabled={busy} onClick={onConfirm}>🏆 Confirmar BINGO!</button>}
          <button className={`btn ${valid ? 'btn-cream' : 'btn-green btn-xl'}`} disabled={busy} onClick={onResume}>
            ▶ Retomar o jogo {valid ? '(sem confirmar)' : ''}
          </button>
          <p className="hint on-dark">
            {valid
              ? 'Confirmar celebra o bingo para todos e mantém a partida pausada. Retomar volta a sortear com as mesmas cartelas.'
              : 'Retomar volta a sortear com as mesmas cartelas e os mesmos números.'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`modal ${wide ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button className="modal-x" onClick={onClose} aria-label="Fechar">✕</button>
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  );
}
