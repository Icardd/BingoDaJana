import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { store } from '../lib/util.js';
import { navigate } from '../App.jsx';
import { Logo, Snowman, Gingerbread, Tree, Dots } from '../components/Art.jsx';
import { LetterRow } from '../components/Bingo.jsx';
import JoinForm from '../components/JoinForm.jsx';
import { Modal } from '../components/Overlays.jsx';

// Cartela de enfeite do topo (sorteada a cada visita, só decorativa)
function demoCard() {
  const cols = [[1, 15], [16, 30], [31, 45], [46, 60], [61, 75]].map(([a, b]) => {
    const pool = Array.from({ length: b - a + 1 }, (_, i) => a + i);
    return Array.from({ length: 5 }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  });
  const marked = new Set();
  while (marked.size < 4) marked.add(Math.floor(Math.random() * 25));
  return { cols, marked };
}

export default function Home() {
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [demo] = useState(demoCard);
  const last = store.last();

  useEffect(() => { document.title = 'Natal da Jana — Bingo de Natal'; }, []);

  function goToHow(e) {
    e.preventDefault();
    const el = document.getElementById('como');
    if (!el) return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }

  async function createRoom() {
    setBusy(true); setError('');
    try {
      const { code, hostToken } = await api('create_room');
      store.setHost(code, hostToken);
      navigate(`/?anfitriao=${code}`);
    } catch (e) { setError(e.message); setBusy(false); }
  }

  return (
    <div className="home">
      <header className="home-header">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Natal da Jana — voltar ao topo"><Logo size={44} /><span>Natal da Jana</span></a>
        <nav>
          <a href="#como" onClick={goToHow}>Como funciona</a>
          <button className="link-btn" onClick={() => setJoining(true)}>Entrar</button>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-text">
          <div className="hero-inner">
            <div className="blob" aria-hidden="true" />
            <Dots />
            <h1><span className="t1">Natal</span><br /><span className="t2">da Jana</span></h1>
            <p>O bingo da ceia: crie a sala, chame a família e marque a cartela junto, de qualquer lugar.</p>
            <div className="btn-row">
              <button className="btn btn-green" onClick={createRoom} disabled={busy}>{busy ? 'Criando…' : 'Criar sala'}</button>
              <button className="btn btn-outline-red" onClick={() => setJoining(true)}>Entrar com código</button>
            </div>
            {error && <p className="form-error">{error}</p>}
            {last && (
              <button className="resume" onClick={() => navigate(last.role === 'host' ? `/?anfitriao=${last.code}` : `/?sala=${last.code}`)}>
                ↩ Voltar para a sala <b>{last.code}</b> {last.role === 'host' ? '(anfitrião)' : ''}
              </button>
            )}
            <Snowman width={84} className="deco-snowman" />
          </div>
        </div>

        <div className="hero-card dots" aria-hidden="true">
          <LetterRow />
          <div className="card-grid">
            {demo.cols[0].flatMap((_, r) => demo.cols.map((col, c) => {
              if (r === 2 && c === 2) return <div key="free" className="cell free"><Tree width="62%" /></div>;
              const idx = r * 5 + c;
              return <div key={idx} className={`cell ${demo.marked.has(idx) ? 'marked drawn' : ''}`}>{col[r]}</div>;
            }))}
          </div>
          <Gingerbread width={84} className="deco-ginger" />
        </div>
      </section>

      <section className="how" id="como" aria-labelledby="como-titulo">
        <div className="how-head">
          <Dots />
          <h2 id="como-titulo">Como funciona</h2>
        </div>
        <div className="steps">
          <div className="step s-red"><div className="step-n">1</div><h3>Crie a sala</h3><p>Você vira o anfitrião e recebe um código para compartilhar.</p></div>
          <div className="step s-yellow"><div className="step-n">2</div><h3>Chame a turma</h3><p>Cada pessoa entra pelo celular, só com o nome, e ganha uma cartela única.</p></div>
          <div className="step s-green"><div className="step-n">3</div><h3>Sorteie e grite</h3><p>As bolas saem na tela. Fechou a cartela? Aperte BINGO!</p></div>
        </div>
      </section>

      <footer className="home-footer dots">
        <div className="ho">ho ho ho!</div>
        <div className="foot-sub">Feito com carinho para o Natal da Jana</div>
      </footer>

      {joining && (
        <Modal title="Entrar na sala" onClose={() => setJoining(false)}>
          <JoinForm onJoined={(code) => navigate(`/?sala=${code}`)} />
        </Modal>
      )}
    </div>
  );
}
