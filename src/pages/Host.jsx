import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { store, roomLink, hostLink, copyText, letterOf, REVEAL } from '../lib/util.js';
import { useRoom, useRevealed, useToast } from '../hooks.js';
import { navigate } from '../App.jsx';
import { Logo, Gingerbread } from '../components/Art.jsx';
import { Ball, Card, Board } from '../components/Bingo.jsx';
import { WinnerOverlay, ClaimReviewOverlay, Modal } from '../components/Overlays.jsx';

const STATUS = {
  lobby: ['🎁', 'Sala aberta — esperando a turma entrar'],
  playing: ['🔔', 'Bingo rolando'],
  paused: ['⏸️', 'Partida pausada'],
  validating: ['🔔', 'Bingo gritado — conferindo a cartela'],
  finished: ['🎄', 'Partida encerrada'],
};

function useHostToken(code) {
  const [token] = useState(() => {
    const m = location.hash.match(/k=([\w-]+)/);
    if (m) { store.setHost(code, m[1]); history.replaceState(null, '', location.pathname + location.search); return m[1]; }
    return store.host(code);
  });
  return token;
}

export default function HostPage({ code }) {
  const hostToken = useHostToken(code);
  useEffect(() => { document.title = `Painel ${code} — Natal da Jana`; }, [code]);

  if (!hostToken) {
    return (
      <div className="page-center"><div className="panel">
        <h1 className="small-title">Você não é o anfitrião dessa sala</h1>
        <p className="lead">Só quem criou a sala consegue sortear. Quer participar do jogo?</p>
        <button className="btn btn-green" onClick={() => navigate(`/?sala=${code}`)}>Entrar como participante</button>
        <button className="link-btn" onClick={() => navigate('/')}>← Início</button>
      </div></div>
    );
  }
  return <Panel code={code} hostToken={hostToken} />;
}

function claimLabel(c) {
  if (c.resolution === 'pending') return '⏳ Conferindo agora';
  if (c.resolution === 'confirmed') return `🏆 Bingo confirmado — ${c.pattern}`;
  return c.status === 'valid' ? `↩️ Cartela completa (${c.pattern}) — jogo retomado sem confirmar` : '❌ Ainda não completou';
}

function useMedia(q) {
  const [m, setM] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(q).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(q); const on = () => setM(mq.matches);
    on(); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

const CAGE = Array.from({ length: 11 }, (_, i) => ({ n: [7, 22, 41, 58, 69, 14, 33, 52, 3, 64, 28][i], x: 14 + ((i * 37) % 62), y: 14 + ((i * 53) % 60), d: (i * 0.17).toFixed(2) }));

function Panel({ code, hostToken }) {
  const { data, error, refresh, realtimeOk } = useRoom({ code, hostToken });
  const [toast, showToast] = useToast();
  const [pending, setPending] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [viewClaim, setViewClaim] = useState(null);
  const [resolving, setResolving] = useState(false);
  const wide = useMedia('(min-width: 1000px) and (min-height: 901px)');
  const [winner, setWinner] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const seenRes = useRef(null); // id do pedido -> resolução já vista

  const draws = data?.draws || [];
  const room = data?.room;
  const { visible, revealing, phase } = useRevealed(draws, !!data, REVEAL.host);
  const drawn = useMemo(() => new Set(visible), [visible]);
  const shownBall = revealing ?? visible[visible.length - 1];
  const spinning = pending || phase === 'spin';
  const busyDrawing = pending || phase !== null;

  // celebra quando um bingo é confirmado (inclusive para o anfitrião)
  useEffect(() => {
    if (!data) return;
    if (seenRes.current === null) { seenRes.current = new Map(data.claims.map((c) => [c.id, c.resolution])); return; }
    for (const c of data.claims) {
      if (seenRes.current.get(c.id) === c.resolution) continue;
      seenRes.current.set(c.id, c.resolution);
      if (c.resolution === 'confirmed') setWinner(c);
    }
  }, [data]);

  // aviso sonoro/vibração quando alguém grita bingo
  const validating = room?.status === 'validating' ? data?.validating : null;
  useEffect(() => { if (validating) navigator.vibrate?.([220, 90, 220]); }, [validating?.id]); // eslint-disable-line

  // confirmar o bingo (celebra e mantém pausado) ou retomar o jogo
  async function resolveClaim(op) {
    if (resolving || !validating) return;
    setResolving(true);
    try { await api('host_action', { code, hostToken, op, claimId: validating.id }); }
    catch (e) { showToast(e.message); }
    finally { await refresh(); setResolving(false); }
  }

  async function act(op, extra = {}) {
    try { await api('host_action', { code, hostToken, op, ...extra }); await refresh(); }
    catch (e) { showToast(e.message); }
  }

  async function draw() {
    if (busyDrawing) return;
    setPending(true);
    try {
      await api('draw', { code, hostToken });
      await refresh();
    } catch (e) { showToast(e.message); await refresh(); }
    finally { setPending(false); }
  }

  async function share() {
    const url = roomLink(code);
    const text = `🎄 Vem jogar o Bingo de Natal! Código da sala: ${code}`;
    if (navigator.share) { try { await navigator.share({ title: 'Natal da Jana', text, url }); return; } catch { /* cancelou */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, '_blank');
  }
  async function copy(text, msg) { showToast((await copyText(text)) ? msg : 'Não consegui copiar 😕'); }

  if (error && (error.status === 404 || error.status === 403)) {
    return (
      <div className="page-center"><div className="panel">
        <h1 className="small-title">{error.status === 404 ? 'Sala não encontrada' : 'Sem permissão'}</h1>
        <p className="lead">{error.status === 404 ? 'Essa sala não existe mais.' : 'A chave de anfitrião não confere com essa sala.'}</p>
        <button className="btn btn-red" onClick={() => { store.setHost(code, null); store.clearLast(); navigate('/'); }}>Voltar ao início</button>
      </div></div>
    );
  }
  if (!data) return <div className="page-center"><div className="loading"><Logo size={64} /><p>Preparando o globo do bingo…</p></div></div>;

  const [icon, text] = STATUS[room.status];
  const online = data.players.filter((p) => p.online).length;
  const finished = room.status === 'finished';
  const canDraw = !busyDrawing && ['lobby', 'playing'].includes(room.status) && draws.length < 75;
  const claims = [...data.claims].reverse();
  const ballSize = wide ? 180 : 130;

  return (
    <div className="host">
      <header className="game-top">
        <button type="button" className="brand sm brand-link" onClick={() => navigate('/')} aria-label="Voltar ao início"><Logo size={34} /><span>Painel do sorteador</span></button>
      </header>

      <main className="host-grid">
        <section className="col">
          <div className="share-card">
            <div className="share-label">Código da sala</div>
            <div className="share-code">{code}</div>
            <div className="row wrap">
              <button className="btn btn-sm btn-red" onClick={share}>📲 Convidar</button>
              <button className="btn btn-sm btn-outline-green" onClick={() => copy(roomLink(code), 'Link copiado!')}>🔗 Copiar link</button>
            </div>
            <Gingerbread width={64} className="deco-ginger" />
          </div>

          <div className="machine dots">
            <div className={`status status-${room.status} on-dark`}><span>{icon}</span> {text}</div>
            <div className={`cage ${spinning ? 'spin' : ''}`} aria-hidden="true">
              {CAGE.map((b, i) => (
                <i key={i} className={`cb cb${i % 5}`} style={{ left: `${b.x}%`, top: `${b.y}%`, animationDelay: `-${b.d}s` }}>{b.n}</i>
              ))}
            </div>
            <div className="chute" aria-live="polite">
              <div className="display">
                {spinning ? <div className="ball ball-empty shake" style={{ width: ballSize, height: ballSize }}>?</div>
                  : shownBall ? <Ball key={shownBall} n={shownBall} size={ballSize} pop
                      hideNumber={phase === 'letter'} revealNumber={phase === 'number'} />
                  : <div className="ball ball-empty" style={{ width: ballSize, height: ballSize }}>?</div>}
              </div>
              <div className="chute-cap">
                {spinning ? <>Misturando as bolinhas<span className="dots-anim" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></>
                  : phase === 'letter' ? `Saiu a letra ${letterOf(shownBall)}… e o número é…`
                  : phase === 'number' ? `${letterOf(shownBall)}-${shownBall}!` : ''}
              </div>
            </div>
            <button className="btn btn-red btn-xl" onClick={draw} disabled={!canDraw}>
              {busyDrawing ? 'Sorteando…' : room.status === 'lobby' ? '🎲 Começar e sortear' : room.status === 'paused' ? 'Partida pausada'
                : room.status === 'validating' ? 'Conferindo o bingo…' : finished ? 'Encerrada' : draws.length >= 75 ? 'Acabaram as bolas' : '🎲 Sortear próximo número'}
            </button>
            <div className="count-line">{visible.length} de 75 sorteados</div>
          </div>

          <div className="controls">
            <div className="seg" role="group" aria-label="Modalidade">
              <button className={room.mode === 'line' ? 'on' : ''} disabled={finished || room.status === 'validating'} onClick={() => act('mode', { mode: 'line' })}>Linha · Coluna · Diagonal</button>
              <button className={room.mode === 'full' ? 'on' : ''} disabled={finished || room.status === 'validating'} onClick={() => act('mode', { mode: 'full' })}>Cartela cheia</button>
            </div>
            <div className="row wrap">
              {room.status === 'playing' && <button className="btn btn-sm btn-yellow" onClick={() => act('pause')}>⏸ Pausar</button>}
              {room.status === 'paused' && <button className="btn btn-sm btn-green" onClick={() => act('resume')}>▶ Retomar</button>}
              {!finished && <button className="btn btn-sm btn-outline-red" onClick={() => setConfirm('finish')}>Encerrar partida</button>}
              <button className="btn btn-sm btn-ghost" onClick={() => setConfirm('reset')}>🔄 Nova partida</button>
            </div>
          </div>
        </section>

        <section className="col">
          <div className="panel-sm">
            <h2>🔔 Pedidos de bingo</h2>
            {!claims.length && <p className="muted">Ninguém gritou bingo ainda. Quando alguém gritar, aparece aqui na hora.</p>}
            <ul className="claims">
              {claims.map((c) => (
                <li key={c.id} className={c.resolution === 'pending' ? 'pending' : c.status}>
                  <div>
                    <b>{c.player_name}</b>
                    <div className="muted sm">{claimLabel(c)} · {new Date(c.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
                  </div>
                  <button className="btn btn-sm btn-outline-green" onClick={() => setViewClaim(c)}>Ver cartela</button>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel-sm">
            <h2>👥 Participantes <span className="muted">({online} online · {data.players.length} no total)</span></h2>
            {!data.players.length && <p className="muted">Compartilhe o código <b>{code}</b> para a família entrar.</p>}
            <ul className="players">
              {data.players.map((p) => <li key={p.id}><i className={p.online ? 'dot on' : 'dot'} />{p.name}</li>)}
            </ul>
          </div>

          <div className="panel-sm">
            <h2>🎱 Números sorteados</h2>
            <Board drawn={drawn} last={visible[visible.length - 1]} />
            <button className="link-btn" onClick={() => setShowBoard(true)}>Ver em tela cheia</button>
          </div>

          <div className="panel-sm">
            <h2>🔑 Link de recuperação</h2>
            <p className="muted sm">Se trocar de aparelho ou perder o painel, abra este link para voltar como anfitrião. Guarde só com você!</p>
            <button className="btn btn-sm btn-outline-green" onClick={() => copy(hostLink(code, hostToken), 'Link do anfitrião copiado!')}>Copiar link do anfitrião</button>
          </div>
        </section>
      </main>

      {winner && <WinnerOverlay name={winner.player_name} pattern={winner.pattern} closeLabel="Fechar" onClose={() => setWinner(null)}>
        <button className="btn btn-yellow" onClick={() => { setViewClaim(winner); setWinner(null); }}>Ver cartela</button>
        {room.status === 'paused' && <button className="btn btn-green" onClick={() => { setWinner(null); act('resume'); }}>▶ Retomar o bingo</button>}
      </WinnerOverlay>}

      {validating && (
        <ClaimReviewOverlay claim={validating} cardData={data.cards?.[validating.player_id]} drawn={new Set(draws)} busy={resolving}
          onConfirm={() => resolveClaim('confirm_claim')} onResume={() => resolveClaim('dismiss_claim')} />
      )}

      {viewClaim && (
        <Modal title={`Cartela de ${viewClaim.player_name}`} onClose={() => setViewClaim(null)}>
          {data.cards?.[viewClaim.player_id] ? (
            <>
              <p className={`verdict ${viewClaim.status}`}>{viewClaim.status === 'valid' ? `✅ Cartela completa — ${viewClaim.pattern}` : '❌ Ainda não completou a combinação'}</p>
              <Card card={data.cards[viewClaim.player_id].card} drawn={new Set(draws)}
                marks={new Set(data.cards[viewClaim.player_id].marks)} winCells={viewClaim.win_cells} />
              <p className="hint">Destaque verde: números sorteados. Amarelo: marcados pelo participante. “?” = marcado, mas ainda não saiu.</p>
            </>
          ) : <p className="muted">Carregando cartela…</p>}
        </Modal>
      )}
      {showBoard && <Modal title="Números sorteados" onClose={() => setShowBoard(false)} wide><Board drawn={drawn} last={visible[visible.length - 1]} /></Modal>}
      {confirm && (
        <Modal title={confirm === 'finish' ? 'Encerrar a partida?' : 'Começar uma nova partida?'} onClose={() => setConfirm(null)}>
          <p className="lead">{confirm === 'finish' ? 'Ninguém poderá mais sortear nem gritar bingo.' : 'Os números sorteados e os pedidos de bingo serão apagados e todos ganham cartelas novas.'}</p>
          <div className="row wrap">
            <button className="btn btn-red" onClick={() => { act(confirm); setConfirm(null); }}>{confirm === 'finish' ? 'Encerrar' : 'Nova partida'}</button>
            <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Cancelar</button>
          </div>
        </Modal>
      )}
      {toast && <div className="toast">{toast}</div>}
      {!realtimeOk && <div className="conn">modo de atualização contínua</div>}
    </div>
  );
}
