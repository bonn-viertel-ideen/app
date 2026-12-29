-- "Das nervt": kurze Ärgernisse (Foto + ein Satz) mit "Nervt mich auch" und Weg zur Idee.
-- "Gelöst": Ideen und Ärgernisse können mit echtem Foto als umgesetzt markiert werden. Idempotent.
create table if not exists public.aerger (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lat double precision not null check (lat between 50.6 and 50.8),
  lng double precision not null check (lng between 7.0 and 7.25),
  ortsteil text not null check (char_length(ortsteil) between 2 and 60),
  bezirk text not null check (char_length(bezirk) between 2 and 40),
  place_name text check (place_name is null or char_length(place_name) <= 60),
  body text not null check (char_length(body) between 3 and 280),
  thema text check (thema is null or thema in ('muell','verkehr','gruen','verweilen','laerm','kaputt','sonstiges')),
  photo_url text check (photo_url is null or photo_url like 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/%'),
  device text not null check (char_length(device) between 8 and 64),
  idea_id uuid references public.ideas(id) on delete set null,
  geloest_at timestamptz,
  geloest_foto text,
  hidden boolean not null default false,
  report_count int not null default 0
);
alter table public.aerger enable row level security;
revoke all on public.aerger from anon, authenticated;
grant all on public.aerger to service_role;
drop policy if exists "aerger anlegen" on public.aerger;
create policy "aerger anlegen" on public.aerger for insert to anon, authenticated
  with check (hidden = false and report_count = 0 and idea_id is null and geloest_at is null and geloest_foto is null);
grant insert (id, lat, lng, ortsteil, bezirk, place_name, body, thema, photo_url, device) on public.aerger to anon, authenticated;

create table if not exists public.nervt_auch (
  aerger_id uuid not null references public.aerger(id) on delete cascade,
  device text not null check (char_length(device) between 8 and 64),
  created_at timestamptz not null default now(),
  primary key (aerger_id, device)
);
alter table public.nervt_auch enable row level security;
revoke all on public.nervt_auch from anon, authenticated;
grant all on public.nervt_auch to service_role;

-- Bremse: höchstens 10 Ärgernisse pro Gerät und Tag
create or replace function public.aerger_bremse() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.aerger where device = new.device and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Heute hast du schon viel gemeldet. Morgen geht es weiter!';
  end if;
  return new;
end $$;
drop trigger if exists aerger_bremse on public.aerger;
create trigger aerger_bremse before insert on public.aerger for each row execute function public.aerger_bremse();

create or replace function public.nervt_mich_auch(p_id uuid, p_device text, p_an boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  if p_an then insert into nervt_auch(aerger_id, device) values (p_id, p_device) on conflict do nothing;
  else delete from nervt_auch where aerger_id = p_id and device = p_device; end if;
  select count(*) into n from nervt_auch where aerger_id = p_id;
  return n;
end $$;

-- Aus einem Ärgernis wurde eine Idee (nur wer die Idee angelegt hat)
create or replace function public.aerger_zur_idee(p_id uuid, p_idea uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from ideas where id = p_idea and device = p_device) then raise exception 'nicht erlaubt'; end if;
  update aerger set idea_id = p_idea where id = p_id and idea_id is null and not hidden;
end $$;

-- Gelöst melden: wer es gemeldet hat, auch ohne Foto; alle anderen nur mit echtem Foto
create or replace function public.melde_geloest(p_kind text, p_id uuid, p_device text, p_foto text)
returns void language plpgsql security definer set search_path = public as $$
declare pre text := 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/'; own boolean;
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  if p_foto is not null and p_foto not like pre || '%' then raise exception 'ungültiges Foto'; end if;
  if p_kind = 'idee' then
    select device = p_device into own from ideas where id = p_id and not example and not hidden;
  elsif p_kind = 'aerger' then
    select device = p_device into own from aerger where id = p_id and not hidden;
  else raise exception 'ungültig'; end if;
  if own is null then raise exception 'Gibt es nicht mehr.'; end if;
  if not own and p_foto is null then raise exception 'Bitte mach ein Foto, wie es jetzt aussieht.'; end if;
  if p_kind = 'idee' then
    update ideas set geloest_at = now(), geloest_foto = p_foto, geloest_by = p_device where id = p_id and geloest_at is null;
  else
    update aerger set geloest_at = now(), geloest_foto = p_foto where id = p_id and geloest_at is null;
  end if;
  if not found then raise exception 'Das wurde schon als gelöst gemeldet.'; end if;
end $$;

revoke all on function public.nervt_mich_auch(uuid, text, boolean) from public;
revoke all on function public.aerger_zur_idee(uuid, uuid, text) from public;
revoke all on function public.melde_geloest(text, uuid, text, text) from public;
grant execute on function public.nervt_mich_auch(uuid, text, boolean) to anon, authenticated;
grant execute on function public.aerger_zur_idee(uuid, uuid, text) to anon, authenticated;
grant execute on function public.melde_geloest(text, uuid, text, text) to anon, authenticated;

-- Melden auch für Ärgernisse
create or replace function public.report_item(p_kind text, p_target uuid, p_device text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_kind not in ('idea','comment','aerger') or char_length(p_device) not between 8 and 64 then
    raise exception 'ungültige Meldung';
  end if;
  insert into reports(kind, target, device, reason) values (p_kind, p_target, p_device, left(p_reason, 200))
  on conflict do nothing;
  select count(*) into n from reports where kind = p_kind and target = p_target;
  if p_kind = 'idea' then
    update ideas set report_count = n, hidden = hidden or n >= 3 where id = p_target;
  elsif p_kind = 'aerger' then
    update aerger set report_count = n, hidden = hidden or n >= 3 where id = p_target;
  else
    update comments set report_count = n, hidden = hidden or n >= 3 where id = p_target;
  end if;
end $$;
do $$ declare r record; begin
  for r in select conname from pg_constraint where conrelid = 'public.reports'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table public.reports drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.reports add constraint reports_kind_check2 check (kind in ('idea','comment','aerger'));

drop view if exists public.aerger_public;
create view public.aerger_public as
select a.id, a.created_at, a.lat, a.lng, a.ortsteil, a.bezirk, a.place_name, a.body, a.thema, a.photo_url,
       a.idea_id, a.geloest_at, a.geloest_foto,
       (select count(*) from public.nervt_auch n where n.aerger_id = a.id)::int as auch
from public.aerger a where not a.hidden;
revoke all on public.aerger_public from anon, authenticated;
grant select on public.aerger_public to anon, authenticated;

-- Gelöst bei Ideen
alter table public.ideas add column if not exists geloest_at timestamptz;
alter table public.ideas add column if not exists geloest_foto text;
alter table public.ideas add column if not exists geloest_by text;

drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example, i.photo_url, i.vision_url,
       i.photo_credit, i.photo_credit_url, i.antrag_at, i.antrag_result, i.antrag_result_at,
       i.kosten, i.folgekosten,
       (i.photo_by is not null and i.photo_by <> i.device) as foto_nachbar,
       i.geloest_at, i.geloest_foto,
       coalesce(r.avg_stars, 0)::numeric(3,2) as stars,
       coalesce(r.n, 0)::int as ratings,
       coalesce(c.n, 0)::int as comments
from public.ideas i
left join (select idea_id, avg(stars) as avg_stars, count(*) as n from public.ratings group by idea_id) r on r.idea_id = i.id
left join (select idea_id, count(*) as n from public.comments where not hidden group by idea_id) c on c.idea_id = i.id
where not i.hidden;
revoke all on public.ideas_public from anon, authenticated;
grant select on public.ideas_public to anon, authenticated;
grant select on public.ideas_public to service_role;
