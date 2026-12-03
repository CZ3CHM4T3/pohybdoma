-- Pozdě omluvená pravidelná lekce (lektor NEmusí přijít, ale klient PLATÍ).
-- Rozšiřuje recurring_cancellations o příznak, že se zrušený termín přesto fakturuje
-- (hodina klientovi „propadá" za plnou cenu).
alter table public.recurring_cancellations
  add column if not exists billed boolean not null default false;

comment on column public.recurring_cancellations.billed is
  'true = pozdě omluveno: termín se lektorovi uvolní (nemusí přijít), ale klientovi se naúčtuje jako proběhlá lekce (plná cena).';

NOTIFY pgrst, 'reload schema';
