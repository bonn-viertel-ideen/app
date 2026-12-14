-- Feedback-Board für die Beta: öffentliche Rückmeldungen mit "Ich auch"-Stimmen,
-- Antworten und Status vom Projekt, Kontaktwünsche nur für das Projekt sichtbar.
-- Mehrfach ausführbar (idempotent).

create table if not exists public.feedback (
  id uuid primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('idee','problem','lob','sonstiges')),
  body text not null check (char_length(body) between 3 and 800),
  name text check (name is null or char_length(name) <= 30),
  device text not null check (char_length(device) between 8 and 64),
  status smallint not null default 0 check (status between 0 and 3),
  answer text check (answer is null or char_length(answer) <= 800),
  answered_at timestamptz,
  hidden boolean not null default false
);
create index if not exists feedback_device_idx on public.feedback(device, created_at);
alter table public.feedback enable row level security;

create table if not exists public.feedback_votes (
  feedback_id uuid not null references public.feedback(id) on delete cascade,
  device text not null check (char_length(device) between 8 and 64),
  created_at timestamptz not null default now(),
  primary key (feedback_id, device)
);
alter table public.feedback_votes enable row level security;

-- Kontaktwünsche: niemand außer dem Projekt (Service-Schlüssel) kann sie lesen
create table if not exists public.feedback_contact (
  feedback_id uuid primary key references public.feedback(id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 120),
  wants_updates boolean not null default false,
  wants_contact boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.feedback_contact enable row level security;

revoke all on public.feedback, public.feedback_votes, public.feedback_contact from anon, authenticated;
-- Die Projekt-Übersicht (Funktion "projekt") liest mit der Service-Rolle
grant all on public.feedback, public.feedback_votes, public.feedback_contact to service_role;
grant select on public.feedback_public to service_role;

drop view if exists public.feedback_public;
create view public.feedback_public as
select f.id, f.created_at, f.kind, f.body, f.name, f.status, f.answer, f.answered_at,
       coalesce(v.n, 0)::int as votes
from public.feedback f
left join (select feedback_id, count(*) as n from public.feedback_votes group by feedback_id) v on v.feedback_id = f.id
where not f.hidden;
revoke all on public.feedback_public from anon, authenticated;
grant select on public.feedback_public to anon, authenticated;

-- Feedback abschicken (mit optionalem Kontaktwunsch)
create or replace function public.submit_feedback(p_id uuid, p_kind text, p_body text, p_name text, p_device text,
  p_email text default null, p_updates boolean default false, p_contact boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'ungültiges Gerät'; end if;
  if (select count(*) from feedback where device = p_device and created_at > now() - interval '1 day') >= 15 then
    raise exception 'Heute hast du schon sehr viel Feedback gegeben. Danke! Morgen geht es weiter.';
  end if;
  insert into feedback(id, kind, body, name, device) values (p_id, p_kind, trim(p_body), nullif(trim(p_name), ''), p_device);
  if nullif(trim(p_email), '') is not null and (p_updates or p_contact) then
    insert into feedback_contact(feedback_id, email, wants_updates, wants_contact)
    values (p_id, lower(trim(p_email)), p_updates, p_contact);
  end if;
end $$;

-- "Ich auch" an- und abschalten; liefert true, wenn die Stimme jetzt gesetzt ist
create or replace function public.vote_feedback(p_id uuid, p_device text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if char_length(p_device) not between 8 and 64 then raise exception 'ungültiges Gerät'; end if;
  if not exists (select 1 from feedback where id = p_id and not hidden) then raise exception 'nicht gefunden'; end if;
  if exists (select 1 from feedback_votes where feedback_id = p_id and device = p_device) then
    delete from feedback_votes where feedback_id = p_id and device = p_device;
    return false;
  end if;
  insert into feedback_votes(feedback_id, device) values (p_id, p_device);
  return true;
end $$;

revoke all on function public.submit_feedback(uuid, text, text, text, text, text, boolean, boolean) from public;
revoke all on function public.vote_feedback(uuid, text) from public;
grant execute on function public.submit_feedback(uuid, text, text, text, text, text, boolean, boolean) to anon, authenticated;
grant execute on function public.vote_feedback(uuid, text) to anon, authenticated;

select 'feedback bereit' as ergebnis;
