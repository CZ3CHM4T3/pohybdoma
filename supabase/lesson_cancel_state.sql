-- Jednotné stavy pro JEDNORÁZOVÉ lekce (lesson_plans) – i pro přesunuté lekce.
-- Aby i přesunutá/jednorázová lekce šla v kalendáři „zrušit (včas)" nebo „pozdě omluvit"
-- (ne jen smazat), a aby bylo dohledatelné kdo a jak.
--   cancel_state: null = aktivní lekce
--                 'cancelled' = zrušeno včas (NEplatí se)
--                 'late'      = pozdě omluveno / propadlá (klient PLATÍ, lektor nemusí přijít)
--   cancelled_by: kdo zrušil (porovnáním s adminem se pozná „já" vs „klient"); null = nikdo
alter table public.lesson_plans
  add column if not exists cancel_state text,
  add column if not exists cancelled_by uuid;

NOTIFY pgrst, 'reload schema';
