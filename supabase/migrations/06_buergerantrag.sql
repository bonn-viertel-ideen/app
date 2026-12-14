-- Bürger*innenantrag nach § 24 GO NRW: Die Person, die eine Idee veröffentlicht hat,
-- kann vermerken, dass sie sie bei der Stadt Bonn eingereicht hat, und später das Ergebnis eintragen.
-- Idempotent: läuft bei jedem Deploy erneut.
alter table public.ideas
  add column if not exists antrag_at timestamptz,
  add column if not exists antrag_result text check (antrag_result is null or char_length(antrag_result) <= 400),
  add column if not exists antrag_result_at timestamptz;

drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example, i.photo_url, i.vision_url,
       i.photo_credit, i.photo_credit_url, i.antrag_at, i.antrag_result, i.antrag_result_at,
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

-- Eingereicht vermerken (oder zurücknehmen). Nur das Gerät, das die Idee veröffentlicht hat.
create or replace function public.mark_antrag(p_id uuid, p_device text, p_done boolean)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  update public.ideas set antrag_at = case when p_done then coalesce(antrag_at, now()) else null end,
                          antrag_result = case when p_done then antrag_result else null end,
                          antrag_result_at = case when p_done then antrag_result_at else null end
   where id = p_id and device = p_device and not example and not hidden
  returning antrag_at into t;
  if not found then raise exception 'nicht erlaubt'; end if;
  return t;
end $$;

-- Ergebnis der Beratung eintragen
create or replace function public.set_antrag_result(p_id uuid, p_device text, p_result text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_result is not null and char_length(trim(p_result)) > 400 then raise exception 'zu lang'; end if;
  update public.ideas set antrag_result = nullif(trim(p_result), ''),
                          antrag_result_at = case when nullif(trim(p_result), '') is null then null else now() end
   where id = p_id and device = p_device and antrag_at is not null and not hidden;
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;

revoke all on function public.mark_antrag(uuid, text, boolean) from public;
revoke all on function public.set_antrag_result(uuid, text, text) from public;
grant execute on function public.mark_antrag(uuid, text, boolean) to anon, authenticated;
grant execute on function public.set_antrag_result(uuid, text, text) to anon, authenticated;
