-- Ideen dürfen auch ohne Bild veröffentlicht werden (nur beschrieben, Foto kommt später).
-- Wer eine Idee veröffentlicht hat, kann später Foto und KI-Vision nachreichen. Idempotent.
alter table public.ideas drop constraint if exists ideas_bild_check;

create or replace function public.set_idea_images(p_id uuid, p_device text, p_photo text, p_vision text)
returns void language plpgsql security definer set search_path = public as $$
declare pre text := 'https://gbldbimvastkwyuubawo.supabase.co/storage/v1/object/public/fotos/';
begin
  if p_vision is null or p_vision not like pre || '%' then raise exception 'ungültiges Bild'; end if;
  if p_photo is not null and p_photo not like pre || '%' then raise exception 'ungültiges Foto'; end if;
  update public.ideas set photo_url = p_photo, vision_url = p_vision
   where id = p_id and device = p_device and not example and not hidden;
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;
revoke all on function public.set_idea_images(uuid, text, text, text) from public;
grant execute on function public.set_idea_images(uuid, text, text, text) to anon, authenticated;

-- Neue Ideen dürfen nicht schon als "eingereicht" angelegt werden
drop policy if exists "ideas anlegen" on public.ideas;
create policy "ideas anlegen" on public.ideas for insert to anon, authenticated
  with check (hidden = false and status = 0 and answer is null and report_count = 0 and example = false
              and antrag_at is null and antrag_result is null);
