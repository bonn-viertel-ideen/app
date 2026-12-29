-- Weitere Entwürfe zum echten Foto, Favoriten, automatisches Hauptbild, Verlauf und Patenschaft. Idempotent.
-- Geräte-Kennungen bleiben intern; öffentlich sind nur die Views ohne device.

alter table public.ideas add column if not exists haupt_fest boolean not null default false; -- Hauptbild von Hand festgelegt
alter table public.ideas add column if not exists vision_vorher text;   -- Skizze vor dem Foto aus der Nachbarschaft
alter table public.ideas add column if not exists owner_seen timestamptz; -- letztes Lebenszeichen der einreichenden Person
alter table public.ideas add column if not exists pate_device text;
alter table public.ideas add column if not exists pate_name text check (pate_name is null or char_length(pate_name) <= 30);
alter table public.ideas add column if not exists pate_at timestamptz;
alter table public.ideas add column if not exists pate_seen timestamptz;
create index if not exists ideas_pate_idx on public.ideas(pate_device);

create table if not exists public.entwuerfe (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  created_at timestamptz not null default now(),
  device text not null,
  vision_url text not null,
  wunsch text check (wunsch is null or char_length(wunsch) <= 300),
  erster boolean not null default false,
  hidden boolean not null default false
);
create index if not exists entwuerfe_idea_idx on public.entwuerfe(idea_id);
create index if not exists entwuerfe_device_idx on public.entwuerfe(device, created_at);

create table if not exists public.entwurf_favs (
  entwurf_id uuid not null references public.entwuerfe(id) on delete cascade,
  device text not null,
  created_at timestamptz not null default now(),
  primary key (entwurf_id, device)
);

create table if not exists public.idea_log (
  id bigserial primary key,
  idea_id uuid not null references public.ideas(id) on delete cascade,
  created_at timestamptz not null default now(),
  art text not null,
  device text
);
create index if not exists idea_log_idea_idx on public.idea_log(idea_id);

alter table public.entwuerfe enable row level security;
alter table public.entwurf_favs enable row level security;
alter table public.idea_log enable row level security;
revoke all on public.entwuerfe, public.entwurf_favs, public.idea_log from anon, authenticated;
grant all on public.entwuerfe, public.entwurf_favs, public.idea_log to service_role;
grant usage, select on sequence public.idea_log_id_seq to service_role;

-- Verlauf: Foto kommt dazu (eigenes oder aus der Nachbarschaft)
create or replace function public.log_foto() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.photo_url is not null and old.photo_url is null then
    insert into idea_log(idea_id, art, device)
    values (new.id, case when new.photo_by is not null and new.photo_by <> new.device then 'foto_nachbar' else 'foto' end, coalesce(new.photo_by, new.device));
  end if;
  return new;
end $$;
drop trigger if exists ideas_log_foto on public.ideas;
create trigger ideas_log_foto after update of photo_url on public.ideas for each row execute function public.log_foto();

-- Nachtrag für schon vorhandene Fotos aus der Nachbarschaft
insert into public.idea_log(idea_id, created_at, art, device)
select i.id, i.photo_at, 'foto_nachbar', i.photo_by from public.ideas i
where i.photo_at is not null and i.photo_by is not null and i.photo_by <> i.device
  and not exists (select 1 from public.idea_log l where l.idea_id = i.id and l.art = 'foto_nachbar');

-- Foto aus der Nachbarschaft: jetzt mit Sicherung der vorherigen Skizze
create or replace function public.set_idea_images_nachbar(p_id uuid, p_device text, p_photo text, p_vision text)
returns void language plpgsql security definer set search_path = public as $$
declare pre text := 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/';
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  if p_photo is null or p_photo not like pre || '%' then raise exception 'ungültiges Foto'; end if;
  if p_vision is null or p_vision not like pre || '%' then raise exception 'ungültiges Bild'; end if;
  if (select count(*) from public.ideas where photo_by = p_device and photo_at > now() - interval '1 day') >= 5 then
    raise exception 'Heute hast du schon genug Fotos beigesteuert. Danke!';
  end if;
  update public.ideas set vision_vorher = vision_url, photo_url = p_photo, vision_url = p_vision, photo_by = p_device, photo_at = now(), haupt_fest = false
   where id = p_id and photo_url is null and not example and not hidden;
  if not found then raise exception 'Diese Idee hat inzwischen schon ein Foto.'; end if;
end $$;
revoke all on function public.set_idea_images_nachbar(uuid, text, text, text) from public;
grant execute on function public.set_idea_images_nachbar(uuid, text, text, text) to anon, authenticated;

-- Wer darf entscheiden? Einreichende Person oder aktive Patin (Lebenszeichen in den letzten 60 Tagen)
create or replace function public.darf_entscheiden(p_idea uuid, p_device text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from ideas where id = p_idea and not hidden
    and (device = p_device or (pate_device = p_device and pate_seen > now() - interval '60 days')));
$$;
revoke all on function public.darf_entscheiden(uuid, text) from public;

-- Hauptbild automatisch: der Entwurf mit den meisten Favoriten, solange niemand es festgelegt hat
create or replace function public.haupt_auto(p_idea uuid) returns void language plpgsql security definer set search_path = public as $$
declare cur text; top_url text; top_n int; cur_n int;
begin
  select vision_url into cur from ideas where id = p_idea and not haupt_fest;
  if not found then return; end if;
  select e.vision_url, (select count(*) from entwurf_favs f where f.entwurf_id = e.id)::int into top_url, top_n
    from entwuerfe e where e.idea_id = p_idea and not e.hidden
    order by 2 desc, e.erster desc, e.created_at asc limit 1;
  if top_url is null or top_url = cur then return; end if;
  select coalesce(sum((select count(*) from entwurf_favs f where f.entwurf_id = e.id)), 0)::int into cur_n
    from entwuerfe e where e.idea_id = p_idea and not e.hidden and e.vision_url = cur;
  if top_n > cur_n then
    update ideas set vision_url = top_url where id = p_idea;
    insert into idea_log(idea_id, art) values (p_idea, 'haupt_auto');
  end if;
end $$;
revoke all on function public.haupt_auto(uuid) from public;

create or replace function public.add_entwurf(p_id uuid, p_device text, p_vision text, p_wunsch text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pre text := 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/'; v ideas%rowtype; nid uuid;
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  if p_vision is null or p_vision not like pre || '%' then raise exception 'ungültiges Bild'; end if;
  select * into v from ideas where id = p_id and not hidden and not example for update;
  if not found or v.photo_url is null then raise exception 'Zu dieser Idee kann man gerade keinen Entwurf machen.'; end if;
  if (select count(*) from entwuerfe where device = p_device and not erster and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Heute hast du schon 3 Entwürfe gemacht. Morgen geht es weiter!';
  end if;
  if not exists (select 1 from entwuerfe where idea_id = p_id and erster) and v.vision_url is not null then
    insert into entwuerfe(idea_id, device, vision_url, erster, created_at)
    values (p_id, coalesce(v.photo_by, v.device), v.vision_url, true, coalesce(v.photo_at, v.created_at));
  end if;
  insert into entwuerfe(idea_id, device, vision_url, wunsch)
  values (p_id, p_device, p_vision, nullif(left(trim(coalesce(p_wunsch, '')), 300), '')) returning id into nid;
  insert into idea_log(idea_id, art, device) values (p_id, 'entwurf', p_device);
  return nid;
end $$;
revoke all on function public.add_entwurf(uuid, text, text, text) from public;
grant execute on function public.add_entwurf(uuid, text, text, text) to anon, authenticated;

create or replace function public.fav_entwurf(p_entwurf uuid, p_device text, p_an boolean)
returns void language plpgsql security definer set search_path = public as $$
declare iid uuid;
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  select idea_id into iid from entwuerfe where id = p_entwurf and not hidden;
  if not found then raise exception 'Diesen Entwurf gibt es nicht mehr.'; end if;
  if p_an then insert into entwurf_favs(entwurf_id, device) values (p_entwurf, p_device) on conflict do nothing;
  else delete from entwurf_favs where entwurf_id = p_entwurf and device = p_device; end if;
  perform haupt_auto(iid);
end $$;
revoke all on function public.fav_entwurf(uuid, text, boolean) from public;
grant execute on function public.fav_entwurf(uuid, text, boolean) to anon, authenticated;

create or replace function public.set_haupt(p_entwurf uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
declare e entwuerfe%rowtype;
begin
  select * into e from entwuerfe where id = p_entwurf and not hidden;
  if not found then raise exception 'Diesen Entwurf gibt es nicht mehr.'; end if;
  if not darf_entscheiden(e.idea_id, p_device) then raise exception 'Das darf nur, wer die Idee eingereicht hat oder Pate ist.'; end if;
  update ideas set vision_url = e.vision_url, haupt_fest = true where id = e.idea_id;
  insert into idea_log(idea_id, art, device) values (e.idea_id, 'haupt_fest', p_device);
end $$;
revoke all on function public.set_haupt(uuid, text) from public;
grant execute on function public.set_haupt(uuid, text) to anon, authenticated;

create or replace function public.entwurf_entfernen(p_entwurf uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
declare e entwuerfe%rowtype; best text;
begin
  select * into e from entwuerfe where id = p_entwurf and not hidden;
  if not found then return; end if;
  if e.erster then raise exception 'Der erste Entwurf gehört zum Foto und bleibt.'; end if;
  if not darf_entscheiden(e.idea_id, p_device) then raise exception 'Das darf nur, wer die Idee eingereicht hat oder Pate ist.'; end if;
  update entwuerfe set hidden = true where id = p_entwurf;
  if (select vision_url from ideas where id = e.idea_id) = e.vision_url then
    select x.vision_url into best from entwuerfe x where x.idea_id = e.idea_id and not x.hidden
      order by (select count(*) from entwurf_favs f where f.entwurf_id = x.id) desc, x.erster desc, x.created_at asc limit 1;
    if best is not null then update ideas set vision_url = best, haupt_fest = false where id = e.idea_id; end if;
  end if;
  insert into idea_log(idea_id, art, device) values (e.idea_id, 'entwurf_entfernt', p_device);
end $$;
revoke all on function public.entwurf_entfernen(uuid, text) from public;
grant execute on function public.entwurf_entfernen(uuid, text) to anon, authenticated;

-- Einreichende Person kann ein Foto aus der Nachbarschaft 14 Tage lang zurückweisen
create or replace function public.nachbar_foto_entfernen(p_id uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update ideas set photo_url = null, vision_url = vision_vorher, vision_vorher = null, photo_by = null, photo_at = null, haupt_fest = false
   where id = p_id and device = p_device and photo_by is not null and photo_by <> p_device and photo_at > now() - interval '14 days';
  if not found then raise exception 'Das Foto lässt sich nicht mehr entfernen. Schreib uns über Feedback, dann kümmern wir uns.'; end if;
  update entwuerfe set hidden = true where idea_id = p_id;
  insert into idea_log(idea_id, art, device) values (p_id, 'foto_entfernt', p_device);
end $$;
revoke all on function public.nachbar_foto_entfernen(uuid, text) from public;
grant execute on function public.nachbar_foto_entfernen(uuid, text) to anon, authenticated;

-- Lebenszeichen beim Öffnen der App (höchstens stündlich wirksam)
create or replace function public.lebenszeichen(p_device text) returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(p_device) not between 8 and 64 then return; end if;
  update ideas set owner_seen = now() where device = p_device and (owner_seen is null or owner_seen < now() - interval '1 hour');
  update ideas set pate_seen = now() where pate_device = p_device and pate_seen > now() - interval '60 days' and pate_seen < now() - interval '1 hour';
end $$;
revoke all on function public.lebenszeichen(text) from public;
grant execute on function public.lebenszeichen(text) to anon, authenticated;

-- Patenschaft für verwaiste Ideen (30 Tage kein Lebenszeichen der einreichenden Person)
create or replace function public.pate_werden(p_id uuid, p_device text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v ideas%rowtype;
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  select * into v from ideas where id = p_id and not hidden and not example for update;
  if not found then raise exception 'Diese Idee gibt es nicht mehr.'; end if;
  if v.device = p_device then raise exception 'Das ist deine eigene Idee, du kümmerst dich ja schon.'; end if;
  if v.created_at > now() - interval '30 days' or coalesce(v.owner_seen, v.created_at) > now() - interval '30 days' then
    raise exception 'Wer die Idee eingereicht hat, war in den letzten 30 Tagen noch da.';
  end if;
  if v.pate_device is not null and v.pate_seen > now() - interval '60 days' then raise exception 'Diese Idee hat schon jemanden, der sich kümmert.'; end if;
  if (select count(*) from ideas where pate_device = p_device and pate_seen > now() - interval '60 days') >= 5 then
    raise exception 'Du kümmerst dich schon um 5 Ideen. Danke!';
  end if;
  update ideas set pate_device = p_device, pate_name = nullif(left(trim(coalesce(p_name, '')), 30), ''), pate_at = now(), pate_seen = now() where id = p_id;
  insert into idea_log(idea_id, art, device) values (p_id, 'pate', p_device);
end $$;
revoke all on function public.pate_werden(uuid, text, text) from public;
grant execute on function public.pate_werden(uuid, text, text) to anon, authenticated;

create or replace function public.pate_beenden(p_id uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update ideas set pate_device = null, pate_name = null, pate_at = null, pate_seen = null where id = p_id and pate_device = p_device;
  if found then insert into idea_log(idea_id, art, device) values (p_id, 'pate_ende', p_device); end if;
end $$;
revoke all on function public.pate_beenden(uuid, text) from public;
grant execute on function public.pate_beenden(uuid, text) to anon, authenticated;

-- Öffentliche Sichten
drop view if exists public.entwuerfe_public;
create view public.entwuerfe_public as
select e.id, e.idea_id, e.created_at, e.vision_url, e.wunsch, e.erster,
       (select count(*) from public.entwurf_favs f where f.entwurf_id = e.id)::int as favs,
       (e.vision_url = i.vision_url) as haupt
from public.entwuerfe e join public.ideas i on i.id = e.idea_id
where not e.hidden and not i.hidden;
grant select on public.entwuerfe_public to anon, authenticated;

drop view if exists public.idea_log_public;
create view public.idea_log_public as
select l.idea_id, l.created_at, l.art from public.idea_log l join public.ideas i on i.id = l.idea_id where not i.hidden;
grant select on public.idea_log_public to anon, authenticated;

drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example, i.photo_url, i.vision_url,
       i.photo_credit, i.photo_credit_url, i.antrag_at, i.antrag_result, i.antrag_result_at,
       i.kosten, i.folgekosten,
       (i.photo_by is not null and i.photo_by <> i.device) as foto_nachbar,
       i.photo_at, i.haupt_fest,
       i.geloest_at, i.geloest_foto,
       (i.pate_device is not null and i.pate_seen > now() - interval '60 days') as pate,
       case when i.pate_device is not null and i.pate_seen > now() - interval '60 days' then i.pate_name end as pate_name,
       (not i.example and i.created_at < now() - interval '30 days' and coalesce(i.owner_seen, i.created_at) < now() - interval '30 days'
         and not (i.pate_device is not null and i.pate_seen > now() - interval '60 days')) as verwaist,
       coalesce(en.n, 0)::int as entwuerfe,
       coalesce(r.avg_stars, 0)::numeric(3,2) as stars,
       coalesce(r.n, 0)::int as ratings,
       coalesce(c.n, 0)::int as comments
from public.ideas i
left join (select idea_id, avg(stars) as avg_stars, count(*) as n from public.ratings group by idea_id) r on r.idea_id = i.id
left join (select idea_id, count(*) as n from public.comments where not hidden group by idea_id) c on c.idea_id = i.id
left join (select idea_id, count(*) as n from public.entwuerfe where not hidden and not erster group by idea_id) en on en.idea_id = i.id
where not i.hidden;
revoke all on public.ideas_public from anon, authenticated;
grant select on public.ideas_public to anon, authenticated;
grant select on public.ideas_public to service_role;

-- Paten dürfen auch den Bürgerantrag und die Kosten-Einschätzung pflegen
create or replace function public.mark_antrag(p_id uuid, p_device text, p_done boolean)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  if not darf_entscheiden(p_id, p_device) then raise exception 'nicht erlaubt'; end if;
  update public.ideas set antrag_at = case when p_done then coalesce(antrag_at, now()) else null end,
                          antrag_result = case when p_done then antrag_result else null end,
                          antrag_result_at = case when p_done then antrag_result_at else null end
   where id = p_id and not example and not hidden
  returning antrag_at into t;
  if not found then raise exception 'nicht erlaubt'; end if;
  return t;
end $$;

create or replace function public.set_antrag_result(p_id uuid, p_device text, p_result text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_result is not null and char_length(trim(p_result)) > 400 then raise exception 'zu lang'; end if;
  if not darf_entscheiden(p_id, p_device) then raise exception 'nicht erlaubt'; end if;
  update public.ideas set antrag_result = nullif(trim(p_result), ''),
                          antrag_result_at = case when nullif(trim(p_result), '') is null then null else now() end
   where id = p_id and antrag_at is not null and not hidden;
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;

create or replace function public.set_idea_kosten(p_id uuid, p_device text, p_kosten text, p_folge boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_kosten is not null and p_kosten not in ('bis2000', 'bis10000', 'ueber10000', 'unklar') then
    raise exception 'ungültig';
  end if;
  if not darf_entscheiden(p_id, p_device) then raise exception 'nicht erlaubt'; end if;
  update public.ideas set kosten = p_kosten, folgekosten = p_folge
   where id = p_id and not example and not hidden;
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;
