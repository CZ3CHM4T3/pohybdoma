-- ════════════════════════════════════════════════════════════════════════════
--  „Volno / zavřeno" – rozsahy dní, kdy se NEkonají pravidelné lekce.
--  V tomhle období se pravidelné lekce negenerují, nejsou v docházce ani se
--  neúčtují. Jednorázové lekce zadané na ty dny zůstávají (ty přidáváš vědomě).
--  Po koncovém dni se vše samo zase rozjede. Spustit v Supabase → SQL Editor.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.recurring_breaks (
  id         uuid primary key default gen_random_uuid(),
  start_date date not null,
  end_date   date not null,
  label      text,
  created_at timestamptz not null default now()
);
create index if not exists recurring_breaks_range_idx on public.recurring_breaks (start_date, end_date);

alter table public.recurring_breaks enable row level security;
grant select, insert, update, delete on public.recurring_breaks to authenticated;

-- Admin spravuje; ostatní přihlášení smí jen číst (ať lze využít i jinde).
drop policy if exists "admin recurring breaks" on public.recurring_breaks;
create policy "admin recurring breaks" on public.recurring_breaks
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "vsichni ctou volno" on public.recurring_breaks;
create policy "vsichni ctou volno" on public.recurring_breaks
  for select to authenticated using (true);

NOTIFY pgrst, 'reload schema';
