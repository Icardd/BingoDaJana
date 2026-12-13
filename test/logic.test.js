import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCard, isValidCard, checkBingo, cardNumbers } from '../api/_lib/cards.js';
import { handle } from '../api/_lib/logic.js';
import { memoryStore } from './memory-store.js';

test('cartelas são válidas, com LIVRE no centro e colunas BINGO', () => {
  for (let i = 0; i < 300; i++) {
    const c = generateCard();
    assert.ok(isValidCard(c));
    assert.equal(c[2][2], 0);
    assert.equal(cardNumbers(c).length, 24);
  }
});

test('validação: linha, coluna, diagonal, cheia e LIVRE', () => {
  const card = generateCard();
  assert.equal(checkBingo(card, [], 'line').valid, false);
  // linha 3 (contém o LIVRE) precisa de só 4 números
  const row3 = card[2].filter((n) => n);
  assert.equal(checkBingo(card, row3.slice(0, 3), 'line').valid, false);
  assert.equal(checkBingo(card, row3, 'line').valid, true);
  const col = card.map((r) => r[0]);
  assert.equal(checkBingo(card, col, 'line').pattern, 'Coluna B');
  const diag = [0, 1, 2, 3, 4].map((i) => card[i][i]).filter((n) => n);
  assert.equal(checkBingo(card, diag, 'line').valid, true);
  assert.equal(checkBingo(card, row3, 'full').valid, false);
  assert.equal(checkBingo(card, cardNumbers(card), 'full').valid, true);
});

test('fluxo completo: sala, entrada, sorteio, marcação e bingo', async () => {
  const s = memoryStore();
  const call = async (b) => handle(s, b);
  const { data: room } = await call({ action: 'create_room' });
  assert.equal(room.code.length, 5);

  const a = (await call({ action: 'join', code: room.code, name: 'Vovó' })).data;
  const dupName = await call({ action: 'join', code: room.code, name: 'vovó' });
  assert.equal(dupName.status, 409);
  const re = (await call({ action: 'join', code: room.code, name: 'Vovó', rejoin: true })).data;
  assert.equal(re.playerId, a.playerId);
  const me = { code: room.code, playerId: a.playerId, token: re.token };

  // token antigo deixa de valer
  const old = (await call({ action: 'state', code: room.code, playerId: a.playerId, token: a.token })).data;
  assert.equal(old.invalidSession, true);

  // só o anfitrião sorteia
  assert.equal((await call({ action: 'draw', code: room.code, hostToken: 'x' })).status, 403);
  assert.equal((await call({ action: 'draw', code: room.code, hostToken: re.token })).status, 403);

  const host = { code: room.code, hostToken: room.hostToken };
  const seen = new Set();
  for (let i = 0; i < 75; i++) {
    const r = await call({ action: 'draw', ...host });
    assert.equal(r.status, 200);
    assert.ok(!seen.has(r.data.number)); seen.add(r.data.number);
  }
  assert.equal((await call({ action: 'draw', ...host })).status, 409); // acabou
  assert.equal(seen.size, 75);

  const st = (await call({ action: 'state', ...me })).data;
  assert.equal(st.draws.length, 75);
  assert.ok(isValidCard(st.me.card));

  // marcações só aceitam números da própria cartela
  const mk = (await call({ action: 'mark', ...me, marks: [st.me.card[0][0], 999, st.me.card[0][0]] })).data;
  assert.deepEqual(mk.marks, [st.me.card[0][0]]);

  // bingo válido mesmo sem marcar nada (valida pelos sorteios reais)
  const cl = (await call({ action: 'claim', ...me })).data;
  assert.equal(cl.pending, true);
  const hs = (await call({ action: 'state', ...host })).data;
  assert.equal(hs.room.status, 'validating'); // jogo travado para todos
  assert.equal(hs.claims[0].status, 'valid');
  assert.equal(hs.claims[0].resolution, 'pending');
  assert.equal(hs.validating.player_name, 'Vovó');
  assert.ok(hs.cards[a.playerId].card);
  // participante não vê cartelas alheias
  assert.equal((await call({ action: 'state', ...me })).data.cards, undefined);
  // anfitrião confirma → pausado e público
  const ok = await call({ action: 'host_action', ...host, op: 'confirm_claim', claimId: cl.claimId });
  assert.equal(ok.status, 200);
  const after = (await call({ action: 'state', ...me })).data;
  assert.equal(after.room.status, 'paused');
  assert.equal(after.validating, null);
  assert.equal(after.claims[0].resolution, 'confirmed');
  assert.equal(after.claims[0].pattern, hs.claims[0].pattern);
});

test('conferência: tela cheia pra todos, sorteio travado, veredito escondido dos participantes', async () => {
  const s = memoryStore();
  const call = (b) => handle(s, b);
  const room = (await call({ action: 'create_room' })).data;
  const host = { code: room.code, hostToken: room.hostToken };
  const ana = (await call({ action: 'join', code: room.code, name: 'Ana' })).data;
  const beto = (await call({ action: 'join', code: room.code, name: 'Beto' })).data;
  const A = { code: room.code, playerId: ana.playerId, token: ana.token };
  const B = { code: room.code, playerId: beto.playerId, token: beto.token };

  // antes do sorteio não dá para gritar
  assert.equal((await call({ action: 'claim', ...A })).status, 409);
  await call({ action: 'draw', ...host });

  const c = (await call({ action: 'claim', ...A })).data;
  assert.equal(c.pending, true);
  assert.equal(c.valid, undefined); // quem gritou não recebe o veredito

  // todos veem o mesmo estado "validando" com o nome de quem gritou
  for (const who of [B, A]) {
    const st = (await call({ action: 'state', ...who })).data;
    assert.equal(st.room.status, 'validating');
    assert.equal(st.validating.player_name, 'Ana');
    assert.equal(st.validating.status, undefined);   // sem veredito
    assert.equal(st.validating.pattern, undefined);
    assert.equal(st.claims[0].win_cells, undefined);
  }
  const hs = (await call({ action: 'state', ...host })).data;
  assert.equal(hs.validating.status, 'invalid');
  assert.ok(hs.validating.missing > 0);

  // travas durante a conferência
  assert.equal((await call({ action: 'draw', ...host })).status, 409);
  assert.equal((await call({ action: 'claim', ...B })).status, 409);
  assert.equal((await call({ action: 'host_action', ...host, op: 'resume' })).status, 409);
  assert.equal((await call({ action: 'host_action', ...host, op: 'mode', mode: 'full' })).status, 409);
  // só o anfitrião resolve; e não dá para confirmar cartela incompleta
  assert.equal((await call({ action: 'host_action', code: room.code, hostToken: 'x', op: 'dismiss_claim' })).status, 403);
  assert.equal((await call({ action: 'host_action', ...host, op: 'confirm_claim' })).status, 409);

  // retomar: volta a rodar, mesmos números e cartelas, pedido arquivado
  const drawsBefore = (await call({ action: 'state', ...host })).data.draws;
  const cardBefore = (await call({ action: 'state', ...A })).data.me.card;
  assert.equal((await call({ action: 'host_action', ...host, op: 'dismiss_claim', claimId: c.claimId })).status, 200);
  const st = (await call({ action: 'state', ...B })).data;
  assert.equal(st.room.status, 'playing');
  assert.equal(st.validating, null);
  assert.equal(st.claims[0].resolution, 'dismissed');
  assert.deepEqual(st.draws, drawsBefore);
  assert.deepEqual((await call({ action: 'state', ...A })).data.me.card, cardBefore);
  assert.equal((await call({ action: 'draw', ...host })).status, 200);
  // já resolvido: repetir dá erro amigável
  assert.equal((await call({ action: 'host_action', ...host, op: 'dismiss_claim' })).status, 409);
});

test('bingo válido pode ser retomado sem confirmar (continuar na mesma cartela / modalidade nova)', async () => {
  const s = memoryStore();
  const call = (b, now) => handle(s, b, now);
  const room = (await call({ action: 'create_room' })).data;
  const host = { code: room.code, hostToken: room.hostToken };
  const p = (await call({ action: 'join', code: room.code, name: 'Tia' })).data;
  const me = { code: room.code, playerId: p.playerId, token: p.token };
  for (let i = 0; i < 75; i++) await call({ action: 'draw', ...host });

  const c = (await call({ action: 'claim', ...me })).data;
  assert.equal((await call({ action: 'state', ...host })).data.validating.status, 'valid');
  await call({ action: 'host_action', ...host, op: 'dismiss_claim' });
  assert.equal((await call({ action: 'state', ...host })).data.room.status, 'playing');
  // continua jogando: troca para cartela cheia e grita de novo (depois do intervalo anti-spam)
  await call({ action: 'host_action', ...host, op: 'mode', mode: 'full' });
  const later = Date.now() + 10_000;
  const again = (await call({ action: 'claim', ...me }, later)).data;
  assert.equal(again.pending, true);
  const hs = (await call({ action: 'state', ...host }, later)).data;
  assert.equal(hs.validating.mode, 'full');
  assert.equal(hs.validating.pattern, 'Cartela cheia');
  assert.equal((await call({ action: 'host_action', ...host, op: 'confirm_claim', claimId: again.claimId })).status, 200);
  assert.notEqual(c.claimId, again.claimId);
});

test('gritos simultâneos: só um entra na conferência', async () => {
  const s = memoryStore();
  const call = (b) => handle(s, b);
  const room = (await call({ action: 'create_room' })).data;
  const host = { code: room.code, hostToken: room.hostToken };
  const names = ['A1', 'B2', 'C3', 'D4'];
  const sessions = [];
  for (const name of names) {
    const j = (await call({ action: 'join', code: room.code, name })).data;
    sessions.push({ code: room.code, playerId: j.playerId, token: j.token });
  }
  await call({ action: 'draw', ...host });
  const res = await Promise.all(sessions.map((m) => call({ action: 'claim', ...m })));
  assert.equal(res.filter((r) => r.status === 200).length, 1);
  assert.equal(res.filter((r) => r.status === 409).length, 3);
  const hs = (await call({ action: 'state', ...host })).data;
  assert.equal(hs.room.status, 'validating');
  assert.equal(hs.claims.filter((c) => c.resolution === 'pending').length, 1);
});

test('encerrar durante a conferência não deixa pedido pendente', async () => {
  const s = memoryStore();
  const call = (b) => handle(s, b);
  const room = (await call({ action: 'create_room' })).data;
  const host = { code: room.code, hostToken: room.hostToken };
  const p = (await call({ action: 'join', code: room.code, name: 'Primo' })).data;
  await call({ action: 'draw', ...host });
  await call({ action: 'claim', code: room.code, playerId: p.playerId, token: p.token });
  await call({ action: 'host_action', ...host, op: 'finish' });
  const hs = (await call({ action: 'state', ...host })).data;
  assert.equal(hs.room.status, 'finished');
  assert.equal(hs.validating, null);
  assert.ok(hs.claims.every((c) => c.resolution !== 'pending'));
});

test('bingo inválido e anti-spam; pausa; reset', async () => {
  const s = memoryStore();
  const call = (b) => handle(s, b);
  const room = (await call({ action: 'create_room' })).data;
  const host = { code: room.code, hostToken: room.hostToken };
  const p = (await call({ action: 'join', code: room.code, name: 'Tio' })).data;
  const me = { code: room.code, playerId: p.playerId, token: p.token };
  await call({ action: 'draw', ...host });
  const bad = (await call({ action: 'claim', ...me })).data;
  assert.equal(bad.pending, true);
  await call({ action: 'host_action', ...host, op: 'dismiss_claim' });
  assert.equal((await call({ action: 'claim', ...me })).status, 429); // anti-spam
  await call({ action: 'host_action', ...host, op: 'pause' });
  assert.equal((await call({ action: 'draw', ...host })).status, 409);
  await call({ action: 'host_action', ...host, op: 'resume' });
  assert.equal((await call({ action: 'draw', ...host })).status, 200);
  const before = (await call({ action: 'state', ...me })).data.me.card;
  await call({ action: 'host_action', ...host, op: 'reset' });
  const after = (await call({ action: 'state', ...me })).data;
  assert.equal(after.draws.length, 0);
  assert.equal(after.room.status, 'lobby');
  assert.notDeepEqual(after.me.card, before);
  assert.equal((await call({ action: 'host_action', code: room.code, hostToken: 'no', op: 'finish' })).status, 403);
});

test('quem já ganhou não grita de novo na mesma modalidade (linha → cartela cheia libera)', async () => {
  const s = memoryStore();
  const call = (b, now) => handle(s, b, now);
  const room = (await call({ action: 'create_room' })).data;
  const host = { code: room.code, hostToken: room.hostToken };
  const p = (await call({ action: 'join', code: room.code, name: 'Vó' })).data;
  const me = { code: room.code, playerId: p.playerId, token: p.token };
  for (let i = 0; i < 75; i++) await call({ action: 'draw', ...host });

  // retomar sem confirmar NÃO conta como vitória
  await call({ action: 'claim', ...me });
  await call({ action: 'host_action', ...host, op: 'dismiss_claim' });
  assert.deepEqual((await call({ action: 'state', ...me })).data.me.won, []);

  // confirmar conta
  const t1 = Date.now() + 10_000;
  const c = (await call({ action: 'claim', ...me }, t1)).data;
  await call({ action: 'host_action', ...host, op: 'confirm_claim', claimId: c.claimId });
  assert.deepEqual((await call({ action: 'state', ...me })).data.me.won, ['line']);
  await call({ action: 'host_action', ...host, op: 'resume' });

  const t2 = Date.now() + 20_000;
  const again = await call({ action: 'claim', ...me }, t2);
  assert.equal(again.status, 409);
  assert.match(again.data.error, /já ganhou a linha/);

  await call({ action: 'host_action', ...host, op: 'mode', mode: 'full' });
  assert.equal((await call({ action: 'claim', ...me }, t2)).status, 200);
});
