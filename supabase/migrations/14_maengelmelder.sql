-- "Hab ich beim Mängelmelder gemeldet": Markierung an Ärgernissen, damit niemand doppelt meldet. Idempotent.
alter table public.aerger add column if not exists mm_at timestamptz;

create or replace function public.melde_maengelmelder(p_id uuid, p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'nicht erlaubt'; end if;
  update aerger set mm_at = now() where id = p_id and mm_at is null and not hidden;
end $$;
revoke all on function public.melde_maengelmelder(uuid, text) from public;
grant execute on function public.melde_maengelmelder(uuid, text) to anon, authenticated;

drop view if exists public.aerger_public;
create view public.aerger_public as
select a.id, a.created_at, a.lat, a.lng, a.ortsteil, a.bezirk, a.place_name, a.body, a.thema, a.photo_url,
       a.idea_id, a.geloest_at, a.geloest_foto,
       (select count(*) from public.nervt_auch n where n.aerger_id = a.id)::int as auch,
       a.mm_at
from public.aerger a where not a.hidden;
grant select on public.aerger_public to anon, authenticated;
