-- Längere Texte: Kommentare bis 1000 Zeichen, Ideen-Beschreibung bis 1200 Zeichen.
-- Idempotent: alte Längen-Checks auf diesen Spalten entfernen, neue benannte Checks anlegen.
do $$
declare r record;
begin
  for r in
    select c.conname, t.relname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public' and c.contype = 'c'
      and ((t.relname = 'comments' and pg_get_constraintdef(c.oid) like '%char_length(body)%')
        or (t.relname = 'ideas' and pg_get_constraintdef(c.oid) like '%char_length(body)%'))
  loop
    execute format('alter table public.%I drop constraint %I', r.relname, r.conname);
  end loop;
end $$;

alter table public.comments add constraint comments_body_laenge check (char_length(body) between 1 and 1000);
alter table public.ideas add constraint ideas_body_laenge check (body is null or char_length(body) <= 1200);
