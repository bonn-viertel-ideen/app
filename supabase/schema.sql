-- Bau dir dein Viertel: Datenbank
-- Einmal komplett im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.
-- Danach nacheinander die Nachträge fix-01-rechte.sql und fix-02-ganz-bonn.sql ausführen.
--
-- Prinzip:
-- * Alle dürfen Ideen und Kommentare anlegen, aber nichts ändern oder löschen.
-- * Gelesen wird nur über die öffentlichen Ansichten (ideas_public, comments_public).
--   Ausgeblendete Beiträge und Geräte-Kennungen sind dort nicht enthalten.
-- * Sterne und Meldungen laufen über zwei Funktionen (rate_idea, report_item).
-- * Ab 3 Meldungen wird ein Beitrag automatisch ausgeblendet.
-- * Moderation: im "Table Editor" bei ideas/comments die Spalte hidden umschalten,
--   Status und Antwort der Stadt in ideas.status (0 bis 3) und ideas.answer pflegen.

create extension if not exists pgcrypto;

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  place_id text not null check (place_id ~ '^[a-z][0-9]{1,2}$'),
  title text not null check (char_length(title) between 3 and 60),
  needs text[] not null default '{}' check (cardinality(needs) <= 8),
  who text[] not null default '{}' check (cardinality(who) <= 5),
  body text check (body is null or char_length(body) <= 400),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  device text not null check (char_length(device) between 8 and 64),
  status smallint not null default 0 check (status between 0 and 3),
  answer text check (answer is null or char_length(answer) <= 400),
  hidden boolean not null default false,
  report_count int not null default 0
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  name text check (name is null or char_length(name) <= 30),
  body text not null check (char_length(body) between 1 and 300),
  device text not null check (char_length(device) between 8 and 64),
  hidden boolean not null default false,
  report_count int not null default 0
);
create index if not exists comments_idea_idx on public.comments(idea_id);

create table if not exists public.ratings (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  device text not null,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (idea_id, device)
);

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('idea','comment')),
  target uuid not null,
  device text not null,
  reason text check (reason is null or char_length(reason) <= 200),
  unique (kind, target, device)
);

-- Zugriffsregeln
alter table public.ideas enable row level security;
alter table public.comments enable row level security;
alter table public.ratings enable row level security;
alter table public.reports enable row level security;

drop policy if exists "ideas anlegen" on public.ideas;
create policy "ideas anlegen" on public.ideas for insert to anon, authenticated
  with check (hidden = false and status = 0 and answer is null and report_count = 0);

drop policy if exists "kommentare anlegen" on public.comments;
create policy "kommentare anlegen" on public.comments for insert to anon, authenticated
  with check (hidden = false and report_count = 0);
grant insert on public.ideas, public.comments to anon, authenticated;
-- Keine select/update/delete-Regeln: direkt lesen, ändern oder löschen geht nicht.

-- Öffentliche Ansichten (ohne Geräte-Kennung, ohne Ausgeblendetes)
create or replace view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       coalesce(r.avg_stars, 0)::numeric(3,2) as stars,
       coalesce(r.n, 0)::int as ratings,
       coalesce(c.n, 0)::int as comments
from public.ideas i
left join (select idea_id, avg(stars) as avg_stars, count(*) as n from public.ratings group by idea_id) r on r.idea_id = i.id
left join (select idea_id, count(*) as n from public.comments where not hidden group by idea_id) c on c.idea_id = i.id
where not i.hidden;

create or replace view public.comments_public as
select c.id, c.created_at, c.idea_id, c.name, c.body
from public.comments c
join public.ideas i on i.id = c.idea_id
where not c.hidden and not i.hidden;

revoke all on public.ideas_public, public.comments_public from anon, authenticated;
grant select on public.ideas_public, public.comments_public to anon, authenticated;

-- Sterne vergeben (eine Bewertung pro Gerät, änderbar)
create or replace function public.rate_idea(p_idea uuid, p_device text, p_stars int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_stars < 1 or p_stars > 5 or char_length(p_device) not between 8 and 64 then
    raise exception 'ungültige Bewertung';
  end if;
  if not exists (select 1 from ideas where id = p_idea and not hidden) then
    raise exception 'Idee nicht gefunden';
  end if;
  insert into ratings(idea_id, device, stars) values (p_idea, p_device, p_stars)
  on conflict (idea_id, device) do update set stars = excluded.stars, created_at = now();
end $$;

-- Beitrag melden (ab 3 Meldungen ausgeblendet)
create or replace function public.report_item(p_kind text, p_target uuid, p_device text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_kind not in ('idea','comment') or char_length(p_device) not between 8 and 64 then
    raise exception 'ungültige Meldung';
  end if;
  insert into reports(kind, target, device, reason) values (p_kind, p_target, p_device, left(p_reason, 200))
  on conflict do nothing;
  select count(*) into n from reports where kind = p_kind and target = p_target;
  if p_kind = 'idea' then
    update ideas set report_count = n, hidden = hidden or n >= 3 where id = p_target;
  else
    update comments set report_count = n, hidden = hidden or n >= 3 where id = p_target;
  end if;
end $$;

revoke all on function public.rate_idea(uuid, text, int) from public;
revoke all on function public.report_item(text, uuid, text, text) from public;
grant execute on function public.rate_idea(uuid, text, int) to anon, authenticated;
grant execute on function public.report_item(text, uuid, text, text) to anon, authenticated;
