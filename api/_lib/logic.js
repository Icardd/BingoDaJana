import crypto from 'node:crypto';
import { generateCard, checkBingo, cardNumbers, ALL_NUMBERS } from './cards.js';

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const newToken = () => crypto.randomBytes(24).toString('base64url');
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)]).join('');
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
export const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 20);

const ONLINE_MS = 45_000;
const SEEN_THROTTLE_MS = 12_000;
const MAX_PLAYERS = 60;

async function getRoom(store, code) {
  const room = await store.getRoomByCode(cleanCode(code));
  if (!room) throw new HttpError(404, 'Sala não encontrada. Confira o código e tente de novo.');
  return room;
}

async function assertHost(store, room, hostToken) {
  const hash = await store.getHostHash(room.id);
  if (!hostToken || !hash || !safeEqual(sha(hostToken), hash)) {
    throw new HttpError(403, 'Somente o anfitrião pode fazer isso.');
  }
}

async function getPlayerSession(store, room, playerId, token) {
  if (!playerId || !token) return null;
  const player = await store.getPlayer(playerId);
  if (!player || player.room_id !== room.id) return null;
  const secret = await store.getSecret(playerId);
  if (!secret || !safeEqual(sha(token), secret.token_hash)) return null;
  return { player, secret };
}

async function requirePlayer(store, room, b) {
  const s = await getPlayerSession(store, room, b.playerId, b.token);
  if (!s) throw new HttpError(401, 'Sessão inválida. Entre na sala novamente.');
  return s;
}

const publicRoom = (r) => ({ id: r.id, code: r.code, status: r.status, mode: r.mode });
// Enquanto o anfitrião confere, os participantes NÃO recebem o veredito (nem a combinação):
// só o anfitrião vê se a cartela está completa. Depois de confirmado, vira público.
const publicClaim = (c, isHost) => {
  const base = {
    id: c.id, player_id: c.player_id, player_name: c.player_name, mode: c.mode,
    resolution: c.resolution, created_at: c.created_at,
  };
  return isHost || c.resolution === 'confirmed'
    ? { ...base, status: c.status, pattern: c.pattern, win_cells: c.win_cells }
    : base;
};
// Modalidades em que o jogador já teve bingo CONFIRMADO nesta partida (a cartela cheia também cobre a linha)
const wonModes = (claims, playerId) => {
  const won = new Set(claims.filter((c) => c.player_id === playerId && c.resolution === 'confirmed').map((c) => c.mode));
  if (won.has('full')) won.add('line');
  return [...won];
};
const byOrder = (a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1);

/* ----------------------------- ações ----------------------------- */

const actions = {
  async create_room(store) {
    const hostToken = newToken();
    for (let i = 0; i < 10; i++) {
      const code = newCode();
      try {
        await store.createRoom({ code, hostHash: sha(hostToken) });
        return { code, hostToken };
      } catch (e) { if (e.code !== 'duplicate') throw e; }
    }
    throw new HttpError(500, 'Não consegui gerar um código de sala. Tente de novo.');
  },

  async join(store, b) {
    const room = await getRoom(store, b.code);
    if (room.status === 'finished') throw new HttpError(409, 'Essa partida já foi encerrada.');
    const name = cleanName(b.name);
    if (name.length < 1) throw new HttpError(400, 'Digite seu nome para entrar.');
    const token = newToken();
    const existing = await store.findPlayerByName(room.id, name);
    if (existing) {
      if (!b.rejoin) throw new HttpError(409, `Já existe alguém chamado “${existing.name}” nessa sala.`, { nameTaken: true });
      await store.updateSecret(existing.id, { token_hash: sha(token) });
      return { code: room.code, playerId: existing.id, token, name: existing.name };
    }
    const players = await store.listPlayers(room.id);
    if (players.length >= MAX_PLAYERS) throw new HttpError(409, 'A sala está cheia.');
    try {
      const player = await store.createPlayer({ roomId: room.id, name, tokenHash: sha(token), card: generateCard() });
      return { code: room.code, playerId: player.id, token, name: player.name };
    } catch (e) {
      if (e.code === 'duplicate') throw new HttpError(409, 'Já existe alguém com esse nome na sala.', { nameTaken: true });
      throw e;
    }
  },

  async state(store, b, now) {
    const room = await getRoom(store, b.code);
    if (b.hostToken) await assertHost(store, room, b.hostToken);
    const [draws, players, allClaims, session] = await Promise.all([
      store.listDraws(room.id),
      store.listPlayers(room.id),
      store.listClaims(room.id),
      b.playerId ? getPlayerSession(store, room, b.playerId, b.token) : null,
    ]);
    const claims = allClaims.slice().sort(byOrder);
    const pending = claims.filter((c) => c.resolution === 'pending');
    // autocorreção: sala "validando" sem nenhum pedido pendente não pode ficar travada
    if (room.status === 'validating' && !pending.length) {
      await store.updateRoom(room.id, { status: 'playing' });
      room.status = 'playing';
    }
    const isHost = !!b.hostToken;
    const out = {
      room: publicRoom(room),
      draws: draws.map((d) => d.number),
      players: players.map((p) => ({ id: p.id, name: p.name })),
      claims: claims.slice(-40).map((c) => publicClaim(c, isHost)),
      // bingo sendo conferido agora (quem gritou) — a tela cheia de todos vem daqui
      validating: room.status === 'validating' && pending.length ? publicClaim(pending[0], isHost) : null,
      serverTime: now,
    };
    if (b.hostToken) {
      out.isHost = true;
      const seen = await store.listSeen(room.id);
      out.players = players.map((p) => ({
        id: p.id, name: p.name, online: !!seen[p.id] && now - new Date(seen[p.id]).getTime() < ONLINE_MS,
      }));
      const ids = [...new Set(out.claims.map((c) => c.player_id))];
      out.cards = await store.getCards(ids);
      if (out.validating) {
        const card = out.cards[out.validating.player_id]?.card;
        out.validating.missing = card ? checkBingo(card, draws.map((d) => d.number), out.validating.mode).missing : null;
      }
    }
    if (b.playerId) {
      if (!session) out.invalidSession = true;
      else {
        out.me = {
          id: session.player.id, name: session.player.name, card: session.secret.card, marks: session.secret.marks || [],
          won: wonModes(allClaims, session.player.id),
        };
        const last = session.secret.last_seen ? new Date(session.secret.last_seen).getTime() : 0;
        if (now - last > SEEN_THROTTLE_MS) await store.updateSecret(session.player.id, { last_seen: new Date(now).toISOString() });
      }
    }
    return out;
  },

  async mark(store, b) {
    const room = await getRoom(store, b.code);
    const { player, secret } = await requirePlayer(store, room, b);
    const valid = new Set(cardNumbers(secret.card));
    const marks = [...new Set((Array.isArray(b.marks) ? b.marks : []).map(Number))].filter((n) => valid.has(n));
    await store.updateSecret(player.id, { marks });
    return { marks };
  },

  async claim(store, b, now) {
    const room = await getRoom(store, b.code);
    const { player, secret } = await requirePlayer(store, room, b);
    if (room.status === 'finished') throw new HttpError(409, 'A partida já foi encerrada.');
    if (room.status === 'lobby') throw new HttpError(409, 'O sorteio ainda não começou.');
    if (room.status === 'validating') {
      throw new HttpError(409, 'Alguém acabou de gritar bingo! Aguarde a conferência da cartela.');
    }
    const [draws, claims] = await Promise.all([store.listDraws(room.id), store.listClaims(room.id)]);
    if (!draws.length) throw new HttpError(409, 'Ainda não saiu nenhum número.');
    if (wonModes(claims, player.id).includes(room.mode)) {
      throw new HttpError(409, room.mode === 'full'
        ? 'Você já ganhou a cartela cheia!'
        : 'Você já ganhou a linha! Aguarde a cartela cheia.');
    }
    const mine = claims.filter((c) => c.player_id === player.id).sort(byOrder);
    const lastMine = mine[mine.length - 1];
    if (lastMine && now - new Date(lastMine.created_at).getTime() < 4000) {
      throw new HttpError(429, 'Calma! Espere alguns segundinhos antes de gritar de novo.');
    }
    // O servidor confere a cartela ORIGINAL contra os números realmente sorteados.
    // O resultado fica guardado só para o anfitrião: quem decide é ele.
    const result = checkBingo(secret.card, draws.map((d) => d.number), room.mode);
    const claim = await store.insertClaim({
      roomId: room.id, playerId: player.id, playerName: player.name, mode: room.mode,
      status: result.valid ? 'valid' : 'invalid', pattern: result.pattern, winCells: result.cells,
      resolution: 'pending',
    });
    // Gritos simultâneos: vale quem chegou primeiro; os outros recebem aviso e esperam.
    const pending = (await store.listClaims(room.id)).filter((c) => c.resolution === 'pending').sort(byOrder);
    if (pending.length && pending[0].id !== claim.id) {
      await store.deleteClaim(claim.id);
      throw new HttpError(409, 'Alguém gritou bingo um instante antes de você! Aguarde a conferência.');
    }
    await store.updateRoom(room.id, { status: 'validating' }); // pausa o jogo para todos
    return { pending: true, claimId: claim.id };
  },

  async draw(store, b) {
    const room = await getRoom(store, b.code);
    await assertHost(store, room, b.hostToken);
    if (room.status === 'finished') throw new HttpError(409, 'A partida já foi encerrada.');
    if (room.status === 'validating') throw new HttpError(409, 'Tem um bingo sendo conferido. Resolva a conferência para continuar.');
    if (room.status === 'paused') throw new HttpError(409, 'A partida está pausada. Retome para continuar sorteando.');
    for (let attempt = 0; attempt < 4; attempt++) {
      const draws = await store.listDraws(room.id);
      const taken = new Set(draws.map((d) => d.number));
      const left = ALL_NUMBERS.filter((n) => !taken.has(n));
      if (!left.length) throw new HttpError(409, 'Todos os 75 números já foram sorteados!');
      const number = left[crypto.randomInt(0, left.length)];
      try {
        await store.insertDraw(room.id, number, draws.length + 1);
        if (room.status === 'lobby') await store.updateRoom(room.id, { status: 'playing' });
        return { number, seq: draws.length + 1 };
      } catch (e) { if (e.code !== 'duplicate') throw e; } // sorteio simultâneo: tenta de novo
    }
    throw new HttpError(409, 'Não deu certo, tente sortear de novo.');
  },

  async host_action(store, b) {
    const room = await getRoom(store, b.code);
    await assertHost(store, room, b.hostToken);
    const st = room.status;
    switch (b.op) {
      case 'start': case 'resume':
        if (st === 'finished') throw new HttpError(409, 'A partida já foi encerrada.');
        if (st === 'validating') throw new HttpError(409, 'Confira o bingo (confirmar ou retomar) antes de continuar.');
        await store.updateRoom(room.id, { status: 'playing' }); break;
      case 'confirm_claim': case 'dismiss_claim': {
        if (st !== 'validating') throw new HttpError(409, 'Não há nenhum bingo para conferir agora.');
        const pending = (await store.listClaims(room.id)).filter((c) => c.resolution === 'pending').sort(byOrder);
        const target = pending[0];
        if (!target) throw new HttpError(409, 'Não há nenhum bingo para conferir agora.');
        if (b.claimId && b.claimId !== target.id) throw new HttpError(409, 'Esse pedido de bingo já foi resolvido.');
        if (b.op === 'confirm_claim') {
          if (target.status !== 'valid') throw new HttpError(409, 'A cartela ainda não completou a combinação, não dá para confirmar.');
          await store.updateRoom(room.id, { status: 'paused' }); // fica pausado para celebrar; o anfitrião retoma quando quiser
          await store.updateClaim(target.id, { resolution: 'confirmed' });
          for (const c of pending.slice(1)) await store.updateClaim(c.id, { resolution: 'dismissed' });
        } else {
          await store.updateRoom(room.id, { status: 'playing' }); // segue o jogo, com os mesmos números e cartelas
          for (const c of pending) await store.updateClaim(c.id, { resolution: 'dismissed' });
        }
        break;
      }
      case 'pause':
        if (st !== 'playing') throw new HttpError(409, 'A partida não está em andamento.');
        await store.updateRoom(room.id, { status: 'paused' }); break;
      case 'finish': {
        await store.updateRoom(room.id, { status: 'finished' });
        for (const c of await store.listClaims(room.id)) if (c.resolution === 'pending') await store.updateClaim(c.id, { resolution: 'dismissed' });
        break;
      }
      case 'mode':
        if (st === 'validating') throw new HttpError(409, 'Não dá para trocar a modalidade durante a conferência.');
        if (!['line', 'full'].includes(b.mode)) throw new HttpError(400, 'Modalidade inválida.');
        await store.updateRoom(room.id, { mode: b.mode }); break;
      case 'reset': {
        await store.resetRoom(room.id);
        const ids = await store.listPlayerIds(room.id);
        for (const id of ids) await store.updateSecret(id, { card: generateCard(), marks: [] });
        await store.updateRoom(room.id, { status: 'lobby', mode: 'line' });
        break;
      }
      default: throw new HttpError(400, 'Ação desconhecida.');
    }
    return { ok: true };
  },
};

export async function handle(store, body, now = Date.now()) {
  try {
    const fn = actions[body?.action];
    if (!fn) throw new HttpError(400, 'Ação desconhecida.');
    return { status: 200, data: await fn(store, body, now) };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, data: { error: e.message, ...e.extra } };
    console.error(e);
    return { status: 500, data: { error: 'Ops, algo deu errado no servidor. Tente de novo.' } };
  }
}
