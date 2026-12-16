-- Grobe Kostenschätzung und "braucht dauerhafte Pflege/Personal" für die
-- Einordnung "Mitmachbudget-tauglich" (Bonner Mitmachbudget: max. 10.000 €,
-- einmalig, ohne dauerhafte Bindung von Geld oder Personal der Stadt).
-- Idempotent: läuft bei jedem Deploy erneut (nach 06, das die View neu anlegt).
alter table public.ideas
  add column if not exists kosten text,
  add column if not exists folgekosten boolean;
alter table public.ideas drop constraint if exists ideas_kosten_check;
alter table public.ideas add constraint ideas_kosten_check
  check (kosten is null or kosten in ('bis2000', 'bis10000', 'ueber10000', 'unklar'));

-- Die Person, die eine Idee veröffentlicht hat, kann die Schätzung später korrigieren.
create or replace function public.set_idea_kosten(p_id uuid, p_device text, p_kosten text, p_folge boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_kosten is not null and p_kosten not in ('bis2000', 'bis10000', 'ueber10000', 'unklar') then
    raise exception 'ungültig';
  end if;
  update public.ideas set kosten = p_kosten, folgekosten = p_folge
   where id = p_id and device = p_device and not example and not hidden;
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;
revoke all on function public.set_idea_kosten(uuid, text, text, boolean) from public;
grant execute on function public.set_idea_kosten(uuid, text, text, boolean) to anon, authenticated;

drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example, i.photo_url, i.vision_url,
       i.photo_credit, i.photo_credit_url, i.antrag_at, i.antrag_result, i.antrag_result_at,
       i.kosten, i.folgekosten,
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
