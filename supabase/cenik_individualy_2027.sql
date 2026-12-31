-- ════════════════════════════════════════════════════════════════════════════
--  INDIVIDUÁLNÍ LEKCE = TŘI CENOVÉ ÚROVNĚ (od 1. 1. 2027)
--   • fitness     → „Individuální lekce – nový klient"   (kotva 1500 od ledna)
--   • ind_staly   → „Individuální lekce – stálý klient"   (1200 od ledna)
--   • ind_kruhac  → „Individuální lekce – stálý + kruháč" (1000 od ledna)
--
--  Na FAKTUŘE u všech tří jen „Individuální lekce" (label). Úroveň je interní
--  (admin_label) → klient nevidí, do jaké škatulky patří.
--
--  Automatika přes service_price_history: lekce DO 31. 12. 2026 se počítají
--  starou cenou 900 (nic se zpětně nerozbije), OD 1. 1. 2027 naskočí nová cena.
--
--  Zařazení lidí (service_key u jejich pravidelných lekcí) se dělá v adminu:
--  Peníze → Faktury → Ceník → panel „Kdo je v které úrovni".
--  Spustit v Supabase → SQL Editor (projekt webu elavgxuequqnptbjswqn). Bezpečné i opakovaně.
-- ════════════════════════════════════════════════════════════════════════════

-- 1) Interní název (ceník) vedle fakturačního labelu.
alter table public.service_catalog add column if not exists admin_label text;

-- 2) „fitness" = nový klient. Na faktuře „Individuální lekce", base zůstává 900.
update public.service_catalog
   set label       = 'Individuální lekce',
       admin_label  = 'Individuální lekce – nový klient',
       intro_term   = coalesce(nullif(intro_term, ''), 'individuální lekce'),
       unit         = 'lekce',
       bill_mode    = 'per_lesson',
       active       = true,
       position     = 1
 where key = 'fitness';

-- 3) Dvě nové úrovně (stejný fakturační label, base 900 → do ledna stejné jako dřív).
insert into public.service_catalog (key, label, admin_label, unit, intro_term, price, bill_mode, active, position) values
  ('ind_staly',  'Individuální lekce', 'Individuální lekce – stálý klient',          'lekce', 'individuální lekce', 900, 'per_lesson', true, 2),
  ('ind_kruhac', 'Individuální lekce', 'Individuální lekce – stálý klient + kruháč', 'lekce', 'individuální lekce', 900, 'per_lesson', true, 3)
on conflict (key) do update
  set label       = excluded.label,
      admin_label = excluded.admin_label,
      unit        = excluded.unit,
      intro_term  = excluded.intro_term,
      bill_mode   = excluded.bill_mode,
      active      = true,
      position    = excluded.position;

-- 4) Ostatní služby posuneme za individuály (kvůli pořadí v ceníku).
update public.service_catalog set position = 4  where key = 'masaz';
update public.service_catalog set position = 5  where key = 'kruhac';
update public.service_catalog set position = 6  where key = 'tenis';
update public.service_catalog set position = 7  where key = 'msgem';
update public.service_catalog set position = 8  where key = 'skolka';
update public.service_catalog set position = 9  where key = 'krouzek';
update public.service_catalog set position = 10 where key = 'jine';

-- 5) Zdražení od 1. 1. 2027 (starší lekce zůstávají na 900).
insert into public.service_price_history (service_key, from_date, price) values
  ('fitness',    '2027-01-01', 1500),
  ('ind_staly',  '2027-01-01', 1200),
  ('ind_kruhac', '2027-01-01', 1000)
on conflict (service_key, from_date) do update set price = excluded.price;

notify pgrst, 'reload schema';
