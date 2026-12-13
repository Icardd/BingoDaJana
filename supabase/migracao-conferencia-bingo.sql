-- 🎄 Natal da Jana — migração: conferência de bingo em tela cheia
-- Para quem JÁ criou o banco com o schema.sql antigo.
-- Cole no SQL Editor do Supabase e clique em "Run". Pode rodar mais de uma vez sem problema.

-- 1) A sala ganha o estado "validating" (bingo sendo conferido)
alter table public.rooms drop constraint if exists rooms_status_check;
alter table public.rooms add constraint rooms_status_check
  check (status in ('lobby','playing','paused','validating','finished'));

-- 2) Cada pedido de bingo passa a ter uma "resolução" decidida pelo anfitrião
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'claims' and column_name = 'resolution'
  ) then
    alter table public.claims add column resolution text not null default 'dismissed'
      check (resolution in ('pending','confirmed','dismissed'));
    -- pedidos antigos que estavam válidos já tinham sido celebrados
    update public.claims set resolution = 'confirmed' where status = 'valid';
    alter table public.claims alter column resolution set default 'pending';
  end if;
end $$;
