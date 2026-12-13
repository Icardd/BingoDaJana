-- 🎄 Natal da Jana — Bingo de Natal
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".

create extension if not exists pgcrypto;

-- Salas ---------------------------------------------------------------
create table if not exists public.rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  status      text not null default 'lobby' check (status in ('lobby','playing','paused','validating','finished')),
  mode        text not null default 'line'  check (mode in ('line','full')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Segredo do anfitrião (hash do token). Ninguém além do servidor lê esta tabela.
create table if not exists public.room_secrets (
  room_id    uuid primary key references public.rooms(id) on delete cascade,
  host_hash  text not null
);

-- Números sorteados ---------------------------------------------------
create table if not exists public.draws (
  id          bigserial primary key,
  room_id     uuid not null references public.rooms(id) on delete cascade,
  number      smallint not null check (number between 1 and 75),
  seq         int not null,
  created_at  timestamptz not null default now(),
  unique (room_id, number),   -- nunca repete número na mesma partida
  unique (room_id, seq)       -- garante ordem e evita sorteio duplo simultâneo
);

-- Participantes (somente dados públicos) -------------------------------
create table if not exists public.players (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 20),
  created_at  timestamptz not null default now()
);
create unique index if not exists players_room_name_uniq on public.players (room_id, lower(name));

-- Cartela, marcações e token de cada participante (privado) ------------
create table if not exists public.player_secrets (
  player_id   uuid primary key references public.players(id) on delete cascade,
  token_hash  text not null,
  card        jsonb not null,
  marks       jsonb not null default '[]'::jsonb,
  last_seen   timestamptz
);

-- Pedidos de bingo ------------------------------------------------------
create table if not exists public.claims (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms(id) on delete cascade,
  player_id    uuid not null references public.players(id) on delete cascade,
  player_name  text not null,
  mode         text not null,
  status       text not null check (status in ('valid','invalid')),
  pattern      text,
  win_cells    jsonb,
  -- decisão do anfitrião: pending (conferindo) | confirmed (bingo confirmado) | dismissed (jogo retomado)
  resolution   text not null default 'pending' check (resolution in ('pending','confirmed','dismissed')),
  created_at   timestamptz not null default now()
);
create index if not exists claims_room_idx on public.claims (room_id, created_at);

-- Segurança (RLS) ------------------------------------------------------
-- Todas as escritas passam pelas funções /api (service role).
-- O navegador só recebe LEITURA das tabelas públicas, para o tempo real.
alter table public.rooms           enable row level security;
alter table public.room_secrets    enable row level security;
alter table public.draws           enable row level security;
alter table public.players         enable row level security;
alter table public.player_secrets  enable row level security;
alter table public.claims          enable row level security;

drop policy if exists "leitura publica" on public.rooms;
drop policy if exists "leitura publica" on public.draws;
drop policy if exists "leitura publica" on public.players;
drop policy if exists "leitura publica" on public.claims;
create policy "leitura publica" on public.rooms   for select to anon using (true);
create policy "leitura publica" on public.draws   for select to anon using (true);
create policy "leitura publica" on public.players for select to anon using (true);
create policy "leitura publica" on public.claims  for select to anon using (true);
-- room_secrets e player_secrets: sem policy = ninguém (além do servidor) enxerga.

-- Tempo real ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['rooms','draws','players','claims'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
