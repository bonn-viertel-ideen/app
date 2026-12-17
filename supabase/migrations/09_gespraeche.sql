-- Gespräche mit dem Begleiter: anonym gespeichert, damit das Projektteam den Begleiter verbessern kann.
-- Keine Verknüpfung zum Gerät, nur eine zufällige Gesprächsnummer. Nur die Edge Functions (service_role)
-- dürfen lesen und schreiben. Einträge werden nach 90 Tagen gelöscht (beim Schreiben, siehe begleiter).
-- Mehrfach ausführbar (idempotent).

create table if not exists public.gespraeche (
  id uuid primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ortsteil text check (ortsteil is null or char_length(ortsteil) <= 60),
  mit_foto boolean,
  messages jsonb not null default '[]'::jsonb,
  turns smallint not null default 0,
  idee_vorgeschlagen boolean not null default false,
  bild boolean not null default false,
  veroeffentlicht boolean not null default false,
  idea_id uuid
);
create index if not exists gespraeche_updated_idx on public.gespraeche(updated_at desc);
alter table public.gespraeche enable row level security;
revoke all on public.gespraeche from anon, authenticated;
grant all on public.gespraeche to service_role;
