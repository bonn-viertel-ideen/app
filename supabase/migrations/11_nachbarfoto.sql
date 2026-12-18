-- Foto aus der Nachbarschaft: Bei Ideen ohne echtes Foto darf jede Person ein Foto beisteuern.
-- Wer es beigesteuert hat (Gerätekennung), bleibt intern; öffentlich ist nur "Foto aus der Nachbarschaft". Idempotent.
alter table public.ideas add column if not exists photo_by text;
alter table public.ideas add column if not exists photo_at timestamptz;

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
  update public.ideas set photo_url = p_photo, vision_url = p_vision, photo_by = p_device, photo_at = now()
   where id = p_id and photo_url is null and not example and not hidden;
  if not found then raise exception 'Diese Idee hat inzwischen schon ein Foto.'; end if;
end $$;
revoke all on function public.set_idea_images_nachbar(uuid, text, text, text) from public;
grant execute on function public.set_idea_images_nachbar(uuid, text, text, text) to anon, authenticated;

drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example, i.photo_url, i.vision_url,
       i.photo_credit, i.photo_credit_url, i.antrag_at, i.antrag_result, i.antrag_result_at,
       i.kosten, i.folgekosten,
       (i.photo_by is not null and i.photo_by <> i.device) as foto_nachbar,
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
