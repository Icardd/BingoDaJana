import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { store, letterOf, REVEAL } from '../lib/util.js';
import { useRoom, useRevealed, useToast } from '../hooks.js';
import { navigate } from '../App.jsx';
import { Logo } from '../components/Art.jsx';
import { Ball, Card, Board } from '../components/Bingo.jsx';
import JoinForm from '../components/JoinForm.jsx';
import { NumberOverlay, WinnerOverlay, ClaimWatchOverlay, Modal } from '../components/Overlays.jsx';

export default function PlayerPage({ code }) {
  const [session, setSession] = useState(() => store.player(code));
  const [notice, setNotice] = useState('');
  useEffect(() => { document.title = `Bingo ${code} — Natal da Jana`; }, [code]);

  if (!session) {
    return (
      <div className="page-center">
        <div className="panel join-panel">
          <Logo size={72} />
          <h1 className="small-title">Natal da Jana</h1>
          <p className="lead">Você foi convidado para o bingo! Digite seu nome para receber sua cartela.</p>
          <JoinForm initialCode={code} lockCode initialName="" notice={notice}
            onJoined={() => { setNotice(''); setSession(store.player(code)); }} />
          <button className="link-btn" onClick={() => navigate('/')}>← Voltar ao início</button>
        </div>
      </div>
    );
  }
  return <Game code={code} session={session}
    onLost={(msg) => { store.setPlayer(code, null); setNotice(msg); setSession(null); }} />;
}

const STATUS = {
  lobby: ['🎁', 'Aguardando o anfitrião começar o sorteio…'],
  playing: ['🔔', 'Bingo rolando! Fique de olho nos números.'],
  paused: ['⏸️', 'Partida pausada. Já já volta!'],
  validating: ['🔔', 'Bingo gritado! Conferindo a cartela…'],
  finished: ['🎄', 'Partida encerrada. Obrigado por jogar!'],
};

function Game({ code, session, onLost }) {
  const { data, error, refresh, realtimeOk } = useRoom({ code, session });
  const [toast, showToast] = useToast();
  const [marks, setMarks] = useState(() => new Set());
  const [showBoard, setShowBoard] = useState(false);
  const [dismissed, setDismissed] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [claimMsg, setClaimMsg] = useState(null);
  const [winner, setWinner] = useState(null);
  const seenRes = useRef(null); // id do pedido -> resolução já vista
  const cardKey = useRef('');
  const dirty = useRef(false);

  const me = data?.me;
  const draws = data?.draws || [];
  const { visible, revealing, phase } = useRevealed(draws, !!me, REVEAL.player);
  const drawn = useMemo(() => new Set(visible), [visible]);
  const last = visible[visible.length - 1];
  const room = data?.room;

  // sessão expirada / outra pessoa assumiu o nome
  useEffect(() => { if (data?.invalidSession) onLost('Sua sessão expirou. Entre de novo com o mesmo nome para recuperar sua cartela.'); }, [data?.invalidSession]); // eslint-disable-line

  // marcações: o servidor guarda; o celular é a fonte da verdade enquanto joga
  useEffect(() => {
    if (!me) return;
    const key = JSON.stringify(me.card);
    if (cardKey.current !== key) { cardKey.current = key; dirty.current = false; setMarks(new Set(me.marks)); }
  }, [me]);

  function toggle(n) {
    if (room?.status === 'finished') return;
    navigator.vibrate?.(12);
    setMarks((prev) => {
      const next = new Set(prev);
      next.has(n) ? next.delete(n) : next.add(n);
      dirty.current = true;
      return next;
    });
  }
  useEffect(() => {
    if (!dirty.current) return undefined;
    const t = setTimeout(() => {
      api('mark', { code, playerId: session.playerId, token: session.token, marks: [...marks] })
        .then(() => { dirty.current = false; })
        .catch(() => showToast('Sem conexão — sua marcação será salva quando voltar.'));
    }, 350);
    return () => clearTimeout(t);
  }, [marks]); // eslint-disable-line

  // som e vibração a cada número novo
  useEffect(() => { if (revealing) setDismissed(null); }, [revealing]);
  useEffect(() => { if (phase === 'number') navigator.vibrate?.([60, 40, 60]); }, [phase]);

  // reage às decisões do anfitrião (sem repetir o que já tinha acontecido antes de entrar)
  useEffect(() => {
    if (!data) return;
    if (seenRes.current === null) { seenRes.current = new Map(data.claims.map((c) => [c.id, c.resolution])); return; }
    for (const c of data.claims) {
      if (seenRes.current.get(c.id) === c.resolution) continue;
      seenRes.current.set(c.id, c.resolution);
      const mine = c.player_id === me?.id;
      if (c.resolution === 'confirmed') setWinner({ name: c.player_name, pattern: c.pattern, isMe: mine });
      else if (c.resolution === 'dismissed') {
        if (mine) setClaimMsg('O anfitrião retomou o jogo. Sua cartela continua valendo — siga marcando os números!');
        else showToast('▶ Jogo retomado! Bola pra frente 🎲');
      }
    }
  }, [data]); // eslint-disable-line

  // sacode o celular quando alguém grita bingo
  const validating = room?.status === 'validating' ? data?.validating : null;
  useEffect(() => { if (validating) navigator.vibrate?.([220, 90, 220]); }, [validating?.id]); // eslint-disable-line

  async function shout() {
    setClaiming(true);
    try {
      await api('claim', { code, playerId: session.playerId, token: session.token });
      refresh(); // a tela cheia de conferência chega junto com o estado da sala
    } catch (e) {
      setClaimMsg(e.message);
      refresh();
    } finally { setClaiming(false); }
  }

  if (error?.status === 404) {
    return (
      <div className="page-center"><div className="panel">
        <h1 className="small-title">Sala não encontrada</h1>
        <p className="lead">Confira o código <b>{code}</b> com quem criou o bingo.</p>
        <button className="btn btn-red" onClick={() => { store.setPlayer(code, null); store.clearLast(); navigate('/'); }}>Voltar ao início</button>
      </div></div>
    );
  }
  if (!me) return <div className="page-center"><div className="loading"><Logo size={64} /><p>Pendurando as bolinhas…</p></div></div>;

  const [icon, text] = STATUS[room.status];
  const alreadyWon = (me.won || []).includes(room.mode);
  const canShout = (room.status === 'playing' || room.status === 'paused') && visible.length > 0 && !claiming && !alreadyWon;
  const recent = visible.slice(-7, -1).reverse();

  return (
    <div className="game">
      <header className="game-top">
        <button type="button" className="brand sm brand-link" onClick={() => navigate('/')} aria-label="Voltar ao início"><Logo size={34} /><span>Natal da Jana</span></button>
        <div className="top-actions">
          <span className="code-chip" title="Código da sala">{code}</span>
        </div>
      </header>

      <main className="game-main">
        <div className="hello">Olá, <b>{me.name}</b>! <span className="muted">· {data.players.length} na sala {realtimeOk ? '' : '· ⏳'}</span></div>
        <div className={`status status-${room.status}`}><span>{icon}</span> {text}</div>
        <div className="mode-pill">Valendo: {room.mode === 'full' ? 'cartela cheia' : 'linha, coluna ou diagonal'}</div>

        <section className="last-panel">
          <div className="last-ball">
            {last ? <Ball key={last} n={last} size={96} /> : <div className="ball ball-empty" style={{ width: 96, height: 96 }}>?</div>}
          </div>
          <div className="last-info">
            <div className="last-label">{last ? 'Último número' : 'Nenhum número ainda'}</div>
            <div className="recent">
              {recent.map((n) => <span key={n} className="mini-ball">{letterOf(n)}{n}</span>)}
            </div>
            <button className="link-btn" onClick={() => setShowBoard(true)}>{visible.length} de 75 · ver todos</button>
          </div>
        </section>

        <Card card={me.card} drawn={drawn} marks={marks} onToggle={room.status === 'finished' ? null : toggle} />
        <p className="hint">Quando o número sair, toque nele na sua cartela para marcar. Tocou errado? Toque de novo para desmarcar.</p>
      </main>

      <div className="bingo-bar">
        <button className="bingo-btn" onClick={shout} disabled={!canShout}>
          {claiming ? 'Conferindo…' : alreadyWon
            ? (room.mode === 'full' ? '🏆 Você já ganhou a cartela cheia!' : '🏆 Você já ganhou a linha! Aguarde a cartela cheia')
            : '🎉 GRITAR BINGO!'}
        </button>
      </div>

      {revealing && dismissed !== revealing && <NumberOverlay n={revealing} phase={phase} onClose={() => setDismissed(revealing)} />}
      {winner && <WinnerOverlay {...winner} onClose={() => setWinner(null)} />}
      {validating && <ClaimWatchOverlay name={validating.player_name} isMe={validating.player_id === me.id} mode={validating.mode} />}
      {claimMsg && (
        <Modal title="Atenção 🔔" onClose={() => setClaimMsg(null)}>
          <p className="lead">{claimMsg}</p>
          <button className="btn btn-green" onClick={() => setClaimMsg(null)}>Continuar jogando</button>
        </Modal>
      )}
      {showBoard && (
        <Modal title="Números sorteados" onClose={() => setShowBoard(false)} wide>
          <Board drawn={drawn} last={last} />
        </Modal>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
