import { createClient } from '@supabase/supabase-js';

function fail(error) {
  const e = new Error(error.message || 'Erro no banco de dados');
  e.code = error.code === '23505' ? 'duplicate' : error.code;
  throw e;
}
const ok = ({ data, error }) => { if (error) fail(error); return data; };

export function createSupabaseStore() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nas variáveis de ambiente.');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  return {
    async createRoom({ code, hostHash }) {
      const room = ok(await db.from('rooms').insert({ code }).select().single());
      const { error } = await db.from('room_secrets').insert({ room_id: room.id, host_hash: hostHash });
      if (error) { await db.from('rooms').delete().eq('id', room.id); fail(error); }
      return room;
    },
    async getRoomByCode(code) { return ok(await db.from('rooms').select('*').eq('code', code).maybeSingle()); },
    async getHostHash(roomId) {
      const r = ok(await db.from('room_secrets').select('host_hash').eq('room_id', roomId).maybeSingle());
      return r?.host_hash;
    },
    async updateRoom(id, patch) { ok(await db.from('rooms').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)); },
    async listDraws(roomId) { return ok(await db.from('draws').select('number,seq').eq('room_id', roomId).order('seq')); },
    async insertDraw(roomId, number, seq) { ok(await db.from('draws').insert({ room_id: roomId, number, seq })); },
    async listPlayers(roomId) { return ok(await db.from('players').select('id,room_id,name,created_at').eq('room_id', roomId).order('created_at')); },
    async listPlayerIds(roomId) { return (await this.listPlayers(roomId)).map((p) => p.id); },
    async getPlayer(id) { return ok(await db.from('players').select('id,room_id,name').eq('id', id).maybeSingle()); },
    async findPlayerByName(roomId, name) {
      const rows = ok(await db.from('players').select('id,room_id,name').eq('room_id', roomId).ilike('name', name.replace(/[%_\\]/g, '\\$&')));
      return rows.find((p) => p.name.toLowerCase() === name.toLowerCase()) || null;
    },
    async createPlayer({ roomId, name, tokenHash, card }) {
      const p = ok(await db.from('players').insert({ room_id: roomId, name }).select('id,room_id,name').single());
      const { error } = await db.from('player_secrets').insert({ player_id: p.id, token_hash: tokenHash, card, marks: [] });
      if (error) { await db.from('players').delete().eq('id', p.id); fail(error); }
      return p;
    },
    async getSecret(playerId) { return ok(await db.from('player_secrets').select('*').eq('player_id', playerId).maybeSingle()); },
    async updateSecret(playerId, patch) { ok(await db.from('player_secrets').update(patch).eq('player_id', playerId)); },
    async listSeen(roomId) {
      const ids = await this.listPlayerIds(roomId);
      if (!ids.length) return {};
      const rows = ok(await db.from('player_secrets').select('player_id,last_seen').in('player_id', ids));
      return Object.fromEntries(rows.map((r) => [r.player_id, r.last_seen]));
    },
    async getCards(ids) {
      if (!ids.length) return {};
      const rows = ok(await db.from('player_secrets').select('player_id,card,marks').in('player_id', ids));
      return Object.fromEntries(rows.map((r) => [r.player_id, { card: r.card, marks: r.marks }]));
    },
    async listClaims(roomId) { return ok(await db.from('claims').select('*').eq('room_id', roomId).order('created_at')); },
    async insertClaim({ roomId, playerId, playerName, mode, status, pattern, winCells, resolution = 'pending' }) {
      return ok(await db.from('claims').insert({
        room_id: roomId, player_id: playerId, player_name: playerName, mode, status, pattern, win_cells: winCells, resolution,
      }).select().single());
    },
    async updateClaim(id, patch) { ok(await db.from('claims').update(patch).eq('id', id)); },
    async deleteClaim(id) { ok(await db.from('claims').delete().eq('id', id)); },
    async resetRoom(roomId) {
      ok(await db.from('claims').delete().eq('room_id', roomId));
      ok(await db.from('draws').delete().eq('room_id', roomId));
    },
  };
}
