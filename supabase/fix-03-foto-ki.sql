-- Nachtrag 3: Foto-KI
-- Einmal im SQL Editor einfügen und auf "Run" klicken. Mehrfaches Ausführen schadet nicht.

-- Speicher für Fotos und KI-Bilder (öffentlich lesbar, schreiben darf nur die Funktion foto-ki)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 3145728, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

-- Kostenbremse: zählt erzeugte Bilder pro Gerät (nur für die Funktion sichtbar)
create table if not exists public.vision_jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  device text not null,
  status text
);
create index if not exists vision_jobs_device_idx on public.vision_jobs(device, created_at);
alter table public.vision_jobs enable row level security;

-- Ideen können ein Foto und ein KI-Bild haben, dann sind Sticker freiwillig
alter table public.ideas
  add column if not exists photo_url text check (photo_url is null or photo_url like 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/%'),
  add column if not exists vision_url text check (vision_url is null or vision_url like 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/%');
alter table public.ideas drop constraint if exists ideas_items_check;
alter table public.ideas add constraint ideas_items_check check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 30);
alter table public.ideas drop constraint if exists ideas_bild_check;
alter table public.ideas add constraint ideas_bild_check check (jsonb_array_length(items) >= 1 or vision_url is not null);

drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example, i.photo_url, i.vision_url,
       coalesce(r.avg_stars, 0)::numeric(3,2) as stars,
       coalesce(r.n, 0)::int as ratings,
       coalesce(c.n, 0)::int as comments
from public.ideas i
left join (select idea_id, avg(stars) as avg_stars, count(*) as n from public.ratings group by idea_id) r on r.idea_id = i.id
left join (select idea_id, count(*) as n from public.comments where not hidden group by idea_id) c on c.idea_id = i.id
where not i.hidden;
revoke all on public.ideas_public from anon, authenticated;
grant select on public.ideas_public to anon, authenticated;

-- Kontrolle: sollte "fotos | true" zeigen
select id, public from storage.buckets where id = 'fotos';
