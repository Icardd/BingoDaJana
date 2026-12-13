import { useState } from 'react';
import { api, ApiError } from '../lib/api.js';
import { store } from '../lib/util.js';

export default function JoinForm({ initialCode = '', lockCode = false, initialName = '', notice, onJoined }) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice || '');
  const [canRejoin, setCanRejoin] = useState(false);

  async function submit(e, rejoin = false) {
    e?.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await api('join', { code, name, rejoin });
      store.setPlayer(r.code, { playerId: r.playerId, token: r.token, name: r.name });
      onJoined(r.code);
    } catch (err) {
      setError(err.message);
      setCanRejoin(err instanceof ApiError && !!err.data.nameTaken);
    } finally { setBusy(false); }
  }

  return (
    <form className="join-form" onSubmit={submit}>
      <label>
        Código da sala
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          maxLength={8} placeholder="ABCDE" autoCapitalize="characters" autoComplete="off" inputMode="text"
          readOnly={lockCode} className="code-input" required autoFocus={!initialCode} />
      </label>
      <label>
        Seu nome
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Como a família te chama?"
          autoComplete="given-name" required autoFocus={!!initialCode} />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {canRejoin && (
        <button type="button" className="btn btn-outline-green" disabled={busy} onClick={(e) => submit(e, true)}>
          Sou eu! Voltar para minha cartela
        </button>
      )}
      <button className="btn btn-red" disabled={busy || code.length < 3 || !name.trim()}>
        {busy ? 'Entrando…' : 'Entrar no bingo 🎄'}
      </button>
    </form>
  );
}
