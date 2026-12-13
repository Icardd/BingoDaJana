import crypto from 'node:crypto';
const dup = () => Object.assign(new Error('dup'), { code: 'duplicate' });
export function memoryStore() {
  const rooms = [], secrets = {}, draws = [], players = [], psec = {}, claims = [];
  const id = () => crypto.randomUUID();
  let seq = 0;
  return {
    async createRoom({ code, hostHash }) {
      if (rooms.some((r) => r.code === code)) throw dup();
      const r = { id: id(), code, status: 'lobby', mode: 'line' }; rooms.push(r); secrets[r.id] = hostHash; return r;
    },
    async getRoomByCode(code) { return rooms.find((r) => r.code === code) || null; },
    async getHostHash(rid) { return secrets[rid]; },
    async updateRoom(rid, p) { Object.assign(rooms.find((r) => r.id === rid), p); },
    async listDraws(rid) { return draws.filter((d) => d.room_id === rid).sort((a, b) => a.seq - b.seq); },
    async insertDraw(rid, number, seq) {
      if (draws.some((d) => d.room_id === rid && (d.number === number || d.seq === seq))) throw dup();
      draws.push({ room_id: rid, number, seq });
    },
    async listPlayers(rid) { return players.filter((p) => p.room_id === rid); },
    async listPlayerIds(rid) { return players.filter((p) => p.room_id === rid).map((p) => p.id); },
    async getPlayer(pid) { return players.find((p) => p.id === pid) || null; },
    async findPlayerByName(rid, n) { return players.find((p) => p.room_id === rid && p.name.toLowerCase() === n.toLowerCase()) || null; },
    async createPlayer({ roomId, name, tokenHash, card }) {
      const p = { id: id(), room_id: roomId, name }; players.push(p);
      psec[p.id] = { player_id: p.id, token_hash: tokenHash, card, marks: [], last_seen: null }; return p;
    },
    async getSecret(pid) { return psec[pid] || null; },
    async updateSecret(pid, patch) { Object.assign(psec[pid], patch); },
    async listSeen(rid) { return Object.fromEntries(players.filter((p) => p.room_id === rid).map((p) => [p.id, psec[p.id].last_seen])); },
    async getCards(ids) { return Object.fromEntries(ids.map((i) => [i, { card: psec[i].card, marks: psec[i].marks }])); },
    async listClaims(rid) { return claims.filter((c) => c.room_id === rid); },
    async insertClaim(c) {
      // timestamps estritamente crescentes (o Postgres tem precisão de microssegundos)
      const row = { id: id(), room_id: c.roomId, player_id: c.playerId, player_name: c.playerName, mode: c.mode, status: c.status, pattern: c.pattern, win_cells: c.winCells, resolution: c.resolution || 'pending', created_at: new Date(Date.now() + (seq++)).toISOString() };
      claims.push(row); return row;
    },
    async updateClaim(cid, patch) { Object.assign(claims.find((c) => c.id === cid), patch); },
    async deleteClaim(cid) { const i = claims.findIndex((c) => c.id === cid); if (i >= 0) claims.splice(i, 1); },
    async resetRoom(rid) {
      for (let i = draws.length - 1; i >= 0; i--) if (draws[i].room_id === rid) draws.splice(i, 1);
      for (let i = claims.length - 1; i >= 0; i--) if (claims[i].room_id === rid) claims.splice(i, 1);
    },
    _psec: psec,
  };
}
