import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './lib/api.js';
import { supabase } from './lib/supabase.js';
import { REVEAL } from './lib/util.js';

/**
 * Mantém o estado da sala sincronizado:
 *  - Supabase Realtime avisa na hora que algo mudou -> buscamos o estado atualizado
 *  - polling de segurança (mais rápido se o realtime cair)
 *  - ao voltar para a aba / reconectar, atualiza sozinho
 */
export function useRoom({ code, hostToken, session }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [realtimeOk, setRealtimeOk] = useState(false);
  const reqId = useRef(0);
  const timer = useRef(null);
  const creds = useRef({});
  creds.current = { code, hostToken, playerId: session?.playerId, token: session?.token };

  const refresh = useCallback(async () => {
    const my = ++reqId.current;
    try {
      const d = await api('state', creds.current);
      if (my !== reqId.current) return null; // resposta velha
      setData(d); setError(null);
      return d;
    } catch (e) {
      if (my !== reqId.current) return null;
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) setError(e);
      else setError((prev) => prev && prev.status ? prev : e); // erro de rede: mantém o último estado
      return null;
    }
  }, []);

  const soon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 120);
  }, [refresh]);

  useEffect(() => { refresh(); }, [refresh, code, hostToken, session?.playerId]);

  const roomId = data?.room?.id;
  useEffect(() => {
    if (!supabase || !roomId) return undefined;
    const ch = supabase.channel(`sala-${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'draws', filter: `room_id=eq.${roomId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'claims', filter: `room_id=eq.${roomId}` }, soon)
      .subscribe((status) => {
        setRealtimeOk(status === 'SUBSCRIBED');
        if (status === 'SUBSCRIBED') refresh();
      });
    return () => { supabase.removeChannel(ch); setRealtimeOk(false); };
  }, [roomId, soon, refresh]);

  useEffect(() => {
    const id = setInterval(refresh, realtimeOk ? 10000 : 3000);
    const vis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', refresh);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', refresh); };
  }, [refresh, realtimeOk]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { data, error, refresh, realtimeOk };
}

/**
 * Revela os números um a um, com suspense, em etapas (veja REVEAL em util.js):
 * "spin" → "letter" → "number". O novo número fica escondido do histórico e
 * das cartelas até a revelação terminar.
 * Retorna { visible, revealing, phase }: phase é null quando não há revelação.
 */
export function useRevealed(draws, loaded, timing = REVEAL.player) {
  const [shown, setShown] = useState(0);
  const [reveal, setReveal] = useState(null); // { n, phase }
  const init = useRef(false);
  const { spin, letter, number } = timing;

  useEffect(() => {
    if (!loaded) return undefined;
    if (!init.current) { init.current = true; setShown(draws.length); return undefined; }
    if (draws.length < shown) { setShown(draws.length); setReveal(null); return undefined; } // nova partida
    if (draws.length === shown) return undefined;
    const total = draws.length;
    const n = draws[total - 1];
    setReveal({ n, phase: 'spin' });
    setShown(total - 1);
    const timers = [
      setTimeout(() => setReveal({ n, phase: 'letter' }), spin),
      setTimeout(() => setReveal({ n, phase: 'number' }), spin + letter),
      setTimeout(() => { setShown(total); setReveal(null); }, spin + letter + number),
    ];
    return () => timers.forEach(clearTimeout);
  }, [draws.length, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Entre o dado chegar e o efeito rodar, já tratamos como "spin" (evita um piscar na tela)
  const incoming = loaded && init.current && draws.length > shown;
  const phase = reveal ? reveal.phase : incoming ? 'spin' : null;
  const revealing = reveal ? reveal.n : incoming ? draws[draws.length - 1] : null;
  return { visible: draws.slice(0, shown), revealing, phase };
}

export function useToast() {
  const [toast, setToast] = useState(null);
  const t = useRef();
  const show = useCallback((msg, ms = 2600) => { setToast(msg); clearTimeout(t.current); t.current = setTimeout(() => setToast(null), ms); }, []);
  return [toast, show];
}
