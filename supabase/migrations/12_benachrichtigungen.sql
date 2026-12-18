-- Freiwillige E-Mail-Benachrichtigungen. Nur die Funktion "benachrichtigung" (service_role) darf lesen/schreiben.
-- Eine Adresse kann mehrere Geräte haben (devices). Idempotent.
create table if not exists public.abos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null unique check (char_length(email) between 5 and 120),
  name text check (name is null or char_length(name) <= 30),
  devices text[] not null default '{}',
  prefs jsonb not null default '{"kommentare":true,"bewertungen":true,"foto":true,"politik":true,"unterstuetzt":true}',
  token text not null unique,                -- Verwalten/Abmelden (steht in jeder Mail)
  confirm_token text unique,                 -- einmalig für die Bestätigung
  pending_device text,
  confirm_sent_at timestamptz,
  confirmed_at timestamptz,
  aktiv_at timestamptz not null default now(), -- letzte Bestätigung oder Besuch der Einstellungen
  geprueft_at timestamptz,                   -- bis hierhin sind Neuigkeiten verschickt
  erinnert_at timestamptz
);
alter table public.abos enable row level security;
revoke all on public.abos from anon, authenticated;
grant all on public.abos to service_role;
create index if not exists ideas_device_idx on public.ideas(device);
create index if not exists ratings_device_idx on public.ratings(device);
