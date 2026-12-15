-- Pravidelné lekce: volitelný konec platnosti („Do kdy").
-- Prázdné (NULL) = bez konce, lekce běží dál. Vyplněné = po tomto dni se už negeneruje ani neúčtuje.
alter table public.recurring_lessons
  add column if not exists until date;

comment on column public.recurring_lessons.until is
  'Poslední den, kdy pravidelná lekce platí. NULL = bez konce. Datum v minulosti = lekce se už negeneruje (klient zůstává v seznamu, ale nemá aktivní termíny).';

NOTIFY pgrst, 'reload schema';
