-- ════════════════════════════════════════════════════════════════════════════
--  QR POZVÁNKA PRO KLIENTA
--  Honza vygeneruje u karty klienta pozvánku (QR + odkaz). Klient ji naskenuje,
--  přihlásí se / zaregistruje a na JEDEN sken se mu:
--    1) propojí účet s jeho kartou klienta (clients.user_id),
--    2) nastaví VIP NAPOŘÁD (dokud je klient) → profiles.tier='vip', tier_until=NULL.
--
--  „Napořád": tier_until = NULL znamená, že členství nevyprší (getSessionUser ho
--  nezneplatní) a upomínkový cron ho přeskočí. VIP klientovi odebereš jen ručně
--  v adminu (nastavením úrovně na FREE).
--
--  Předpoklad: clients.user_id už existuje (viz client_videos.sql).
--  Spustit v Supabase → SQL Editor. Bezpečné i opakovaně.
-- ════════════════════════════════════════════════════════════════════════════

-- Pro jistotu i tady (kdyby se client_videos.sql ještě nespustil).
alter table public.clients
  add column if not exists user_id uuid references auth.users (id) on delete set null;

-- 1) Tabulka pozvánek. Jedna aktivní pozvánka na kartu klienta (client_id unique).
create table if not exists public.client_invites (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null unique references public.clients (id) on delete cascade,
  token       text not null unique,
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.client_invites enable row level security;
-- Žádný přímý přístup; vše přes funkce níže.
revoke all on public.client_invites from anon, authenticated;

-- 2) Admin: vytvoř (nebo přegeneruj) pozvánku pro klienta a vrať token.
--    Přegenerování zneplatní starý odkaz (token se přepíše) a vynuluje redeemed.
create or replace function public.create_client_invite(p_client_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_token text;
begin
  if not public.is_admin() then raise exception 'Nedostatecna opravneni'; end if;
  if not exists (select 1 from public.clients where id = p_client_id) then
    raise exception 'Klient neexistuje';
  end if;

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  insert into public.client_invites (client_id, token)
  values (p_client_id, v_token)
  on conflict (client_id) do update
    set token = excluded.token,
        redeemed_by = null,
        redeemed_at = null,
        created_at = now();

  return v_token;
end;
$$;
grant execute on function public.create_client_invite(uuid) to authenticated;

-- 3) Veřejné (i nepřihlášený): podle tokenu vrať jen jméno klienta a jestli platí.
--    Nic citlivého; slouží k uvítání na stránce pozvánky.
create or replace function public.get_client_invite(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  rec record;
begin
  select ci.id, ci.redeemed_by, c.name, c.user_id
    into rec
    from public.client_invites ci
    join public.clients c on c.id = ci.client_id
   where ci.token = p_token;

  if not found then
    return jsonb_build_object('valid', false);
  end if;

  return jsonb_build_object(
    'valid', true,
    'name', split_part(coalesce(rec.name, ''), ' ', 1),  -- jen křestní jméno
    'already_linked', rec.user_id is not null
  );
end;
$$;
grant execute on function public.get_client_invite(text) to anon, authenticated;

-- 4) Přihlášený: uplatní pozvánku → propojí účet s kartou + VIP napořád.
--    Vrací: 'not_logged' | 'invalid' | 'ok'
create or replace function public.redeem_client_invite(p_token text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_client_id uuid;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return 'not_logged'; end if;

  select client_id into v_client_id
    from public.client_invites
   where token = p_token;
  if v_client_id is null then return 'invalid'; end if;

  -- 1) Propoj kartu klienta s tímto účtem.
  update public.clients set user_id = v_uid where id = v_client_id;

  -- 2) VIP napořád (dokud je klient). tier_until = NULL → nevyprší.
  update public.profiles
     set tier = 'vip',
         tier_since = coalesce(tier_since, now()),
         tier_until = null
   where id = v_uid;

  -- 3) Označ pozvánku jako uplatněnou (necháme platnou pro případ přelinkování).
  update public.client_invites
     set redeemed_by = v_uid, redeemed_at = now()
   where token = p_token;

  return 'ok';
end;
$$;
grant execute on function public.redeem_client_invite(text) to authenticated;
