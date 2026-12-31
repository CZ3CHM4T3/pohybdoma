-- Stav doručení e-mailů z Resend webhooků, párováno přes e-mail příjemce.
-- Používá sekce „Zprávy" v adminu (doručeno / otevřeno / bounce).
-- Zápis jde jen přes service role (webhook /api/resend-webhook), čtení jen admin.

create table if not exists public.email_delivery (
  email         text primary key,          -- e-mail příjemce (lowercase)
  status        text,                       -- sent | delivered | bounced | complained
  last_subject  text,                       -- předmět posledního mailu (kvůli orientaci)
  delivered_at  timestamptz,
  opened_at     timestamptz,
  bounced_at    timestamptz,
  updated_at    timestamptz not null default now()
);

alter table public.email_delivery enable row level security;

-- Čtení jen pro admina (Honzu).
drop policy if exists email_delivery_admin_read on public.email_delivery;
create policy email_delivery_admin_read on public.email_delivery
  for select using (public.is_admin());

-- Žádná insert/update policy pro běžné role → zapisovat může jen service role (bypassuje RLS).

notify pgrst, 'reload schema';
