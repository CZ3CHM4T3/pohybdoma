-- ════════════════════════════════════════════════════════════════════════════
--  OPRAVA: vrácení prosince na původní ceny
--
--  Ruční přehození lidí do úrovní „stálý" / „stálý + kruháč" změnilo u jejich
--  lekcí service_key na ind_staly / ind_kruhac. Ty mají základní cenu 900 BEZ
--  data → přepočítal se zpětně i prosinec (spadl z původní ceny na 900).
--
--  Tohle vrátí všechny individuály zpátky na „fitness", takže se u nich obnoví
--  jejich původní ceny (z price_kc, resp. z osobní ceny) i za prosinec.
--  Nové lednové ceny nastavíme pak správně – datumově, ať se prosinec nehne.
--
--  Bezpečné: klíče ind_staly/ind_kruhac vznikly teprve teď, takže na nich nejsou
--  žádná historická data, která bychom tím poškodili.
--  Spustit v Supabase → SQL Editor (projekt webu elavgxuequqnptbjswqn).
-- ════════════════════════════════════════════════════════════════════════════

update public.recurring_lessons
   set service_key = 'fitness'
 where service_key in ('ind_staly', 'ind_kruhac');
