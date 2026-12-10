-- Nachtrag 2: ganz Bonn auf echter Karte, Kategorien, Beispielideen
-- Einmal im SQL Editor einfügen und auf "Run" klicken. Mehrfaches Ausführen schadet nicht.

-- Neue Spalten: Ort auf der Karte, Ortsteil, Stadtbezirk, Ortsname, Hintergrund, Kategorie, Beispiel-Kennzeichen
alter table public.ideas alter column place_id drop not null;
alter table public.ideas
  add column if not exists lat double precision check (lat is null or lat between 50.60 and 50.80),
  add column if not exists lng double precision check (lng is null or lng between 6.98 and 7.25),
  add column if not exists ortsteil text check (ortsteil is null or char_length(ortsteil) <= 40),
  add column if not exists bezirk text check (bezirk is null or bezirk in ('Bonn','Bad Godesberg','Beuel','Hardtberg')),
  add column if not exists place_name text check (place_name is null or char_length(place_name) <= 60),
  add column if not exists bg text check (bg is null or bg in ('platz','wiese','brache','ecke')),
  add column if not exists category text check (category is null or char_length(category) <= 40),
  add column if not exists example boolean not null default false;
alter table public.ideas drop constraint if exists ideas_ort_check;
alter table public.ideas add constraint ideas_ort_check check (place_id is not null or (lat is not null and lng is not null));

-- Beispielideen darf nur das Projektteam anlegen (hier per SQL), nicht die App
drop policy if exists "ideas anlegen" on public.ideas;
create policy "ideas anlegen" on public.ideas for insert to anon, authenticated
  with check (hidden = false and status = 0 and answer is null and report_count = 0 and example = false);

-- Öffentliche Ansicht mit den neuen Spalten
drop view if exists public.ideas_public;
create view public.ideas_public as
select i.id, i.created_at, i.place_id, i.title, i.needs, i.who, i.body, i.items, i.status, i.answer,
       i.lat, i.lng, i.ortsteil, i.bezirk, i.place_name, i.bg, i.category, i.example,
       coalesce(r.avg_stars, 0)::numeric(3,2) as stars,
       coalesce(r.n, 0)::int as ratings,
       coalesce(c.n, 0)::int as comments
from public.ideas i
left join (select idea_id, avg(stars) as avg_stars, count(*) as n from public.ratings group by idea_id) r on r.idea_id = i.id
left join (select idea_id, count(*) as n from public.comments where not hidden group by idea_id) c on c.idea_id = i.id
where not i.hidden;
revoke all on public.ideas_public from anon, authenticated;
grant select on public.ideas_public to anon, authenticated;

-- Beispielideen zum Inspirieren (ohne erfundene Bewertungen)
insert into public.ideas (id, title, needs, who, body, items, device, lat, lng, ortsteil, bezirk, place_name, bg, category, example) values
('d2a46e34-d240-5fcd-abba-ee4ab9fa055f','Schatten und Wasser für den Friedensplatz',array['Schatten','Grün','Sitzplätze']::text[],array['Alle']::text[],'Im Sommer heizt sich der Platz stark auf. Bäume, ein Sonnensegel und ein Trinkbrunnen würden ihn zum Ort zum Bleiben machen.','[{"t": "baum", "x": 50, "y": 180, "k": 1, "f": false}, {"t": "segel", "x": 180, "y": 178, "k": 1, "f": false}, {"t": "brunnen", "x": 260, "y": 214, "k": 1, "f": false}, {"t": "bank", "x": 140, "y": 232, "k": 1, "f": false}, {"t": "baum", "x": 318, "y": 186, "k": 1, "f": true}, {"t": "leute", "x": 96, "y": 252, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.7357,7.0975,'Bonn-Zentrum','Bonn','Friedensplatz','platz','Grün & Klima',true),
('b3c04576-8239-5a4c-b673-bac75a63dadb','Sitzstufen und Café am Beueler Rheinufer',array['Treffpunkt','Sitzplätze']::text[],array['Alle']::text[],'Mit Blick aufs Wasser einen Kaffee trinken und den Abend genießen.','[{"t": "cafe", "x": 100, "y": 214, "k": 1, "f": false}, {"t": "cafe", "x": 230, "y": 224, "k": 1, "f": true}, {"t": "bank", "x": 170, "y": 252, "k": 1, "f": false}, {"t": "lampe", "x": 310, "y": 200, "k": 1, "f": false}, {"t": "leute", "x": 50, "y": 246, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.7372,7.1128,'Beuel-Mitte','Beuel','Rheinufer Beuel','wiese','Treffpunkt & Kultur',true),
('769f1db9-6de9-59fb-a79a-a4bbc7f400e2','Wasserspiel für heiße Tage am Theaterplatz',array['Spielen','Schatten']::text[],array['Kinder','Familien']::text[],'Ein Wasserspiel, in dem Kinder an heißen Tagen herumspringen können, und Schatten für die Eltern.','[{"t": "wasser", "x": 180, "y": 232, "k": 1, "f": false}, {"t": "segel", "x": 90, "y": 178, "k": 1, "f": false}, {"t": "bank", "x": 290, "y": 236, "k": 1, "f": true}, {"t": "leute", "x": 120, "y": 256, "k": 1, "f": false}, {"t": "baum", "x": 330, "y": 186, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.6838,7.1555,'Alt-Godesberg','Bad Godesberg','Theaterplatz','platz','Grün & Klima',true),
('b4c08094-11e3-54a8-88c6-0d511da9cee8','Lesebänke unter den Kastanien',array['Ruhe','Sitzplätze']::text[],array['Ältere','Alle']::text[],'Mehr Bänke, damit man unterwegs auch mal eine Pause machen kann.','[{"t": "baum", "x": 60, "y": 182, "k": 1, "f": false}, {"t": "baum", "x": 300, "y": 184, "k": 1, "f": true}, {"t": "bank", "x": 130, "y": 226, "k": 1, "f": false}, {"t": "bank", "x": 240, "y": 230, "k": 1, "f": true}, {"t": "lampe", "x": 190, "y": 196, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.7272,7.0925,'Weststadt','Bonn','Poppelsdorfer Allee','wiese','Ruhe & Sitzen',true),
('4a195a12-7496-5e29-b5ed-54da793e3134','Bühne und Treffpunkt für Jugendliche',array['Treffpunkt','Kultur']::text[],array['Jugendliche']::text[],'Ein Ort, an dem Jugendliche Musik machen und sich treffen können, ohne jemanden zu stören.','[{"t": "buehne", "x": 180, "y": 188, "k": 1, "f": false}, {"t": "lampe", "x": 70, "y": 204, "k": 1, "f": false}, {"t": "lampe", "x": 292, "y": 204, "k": 1, "f": true}, {"t": "leute", "x": 130, "y": 250, "k": 1, "f": false}, {"t": "leute", "x": 240, "y": 256, "k": 1, "f": true}]'::jsonb,'projektteam-beispiel',50.7475,7.052,'Tannenbusch','Bonn','Platz im Ortszentrum','brache','Treffpunkt & Kultur',true),
('1f84ff47-5d8b-5a63-bc75-e971e473d60b','Bushaltestelle mit grünem Dach',array['Schatten','Grün','Sitzplätze']::text[],array['Ältere','Alle']::text[],'Ein Dach mit Pflanzen spendet Schatten und kühlt. Dazu eine Bank, damit das Warten nicht nervt.','[{"t": "segel", "x": 160, "y": 176, "k": 1, "f": false}, {"t": "bank", "x": 170, "y": 196, "k": 1, "f": false}, {"t": "beet", "x": 60, "y": 196, "k": 1, "f": false}, {"t": "baum", "x": 310, "y": 182, "k": 1, "f": true}, {"t": "leute", "x": 240, "y": 196, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.7185,7.0465,'Duisdorf','Hardtberg','Bushaltestelle im Ortskern','ecke','Grün & Klima',true),
('456027e5-9a32-5815-a78e-f1fe87d76970','Fahrradbügel statt Falschparker',array['Sicherheit']::text[],array['Kinder','Jugendliche']::text[],'Wenn an der Ecke Räder statt Autos stehen, sehen Kinder beim Überqueren wieder etwas.','[{"t": "rad", "x": 80, "y": 196, "k": 1, "f": false}, {"t": "rad", "x": 160, "y": 198, "k": 1, "f": false}, {"t": "rad", "x": 240, "y": 200, "k": 1, "f": false}, {"t": "baum", "x": 326, "y": 184, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.718,7.104,'Kessenich','Bonn','Straßenecke im Ortskern','ecke','Mobilität & Sicherheit',true),
('c6bac600-8f93-57a1-ad73-f7f578655606','Kletter- und Matschecke',array['Spielen','Grün']::text[],array['Kinder']::text[],'Zum Klettern, Matschen und Draußensein, ganz ohne Plastik.','[{"t": "schaukel", "x": 90, "y": 190, "k": 1, "f": false}, {"t": "rutsche", "x": 230, "y": 196, "k": 1, "f": false}, {"t": "beet", "x": 300, "y": 240, "k": 1, "f": false}, {"t": "leute", "x": 160, "y": 250, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.7035,7.1129,'Dottendorf','Bonn','Wiese am Ortsrand','wiese','Spielen & Bewegung',true),
('0966041f-535a-5509-8d70-8457b833ac4e','Gemeinschaftsgarten auf der Brache',array['Grün','Treffpunkt']::text[],array['Alle']::text[],'Gemeinsam gärtnern, ernten und Nachbarn kennenlernen.','[{"t": "beet", "x": 90, "y": 214, "k": 1, "f": false}, {"t": "beet", "x": 190, "y": 222, "k": 1, "f": false}, {"t": "beet", "x": 282, "y": 210, "k": 1, "f": false}, {"t": "bank", "x": 150, "y": 252, "k": 1, "f": false}, {"t": "baum", "x": 40, "y": 180, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.6985,7.1335,'Friesdorf','Bad Godesberg','Brachfläche','brache','Grün & Klima',true),
('eee33a3d-3cce-5fa3-ab17-06e7b1bb860e','Picknickplatz mit Trinkbrunnen am Rhein',array['Treffpunkt','Schatten']::text[],array['Familien']::text[],'Ein schattiger Platz zum Picknicken, mit Trinkwasser für Radfahrer und Spaziergänger.','[{"t": "baum", "x": 70, "y": 184, "k": 1, "f": false}, {"t": "cafe", "x": 170, "y": 222, "k": 1, "f": false}, {"t": "brunnen", "x": 260, "y": 214, "k": 1, "f": false}, {"t": "bank", "x": 300, "y": 246, "k": 1, "f": true}, {"t": "leute", "x": 110, "y": 254, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.6655,7.189,'Mehlem','Bad Godesberg','Rheinufer Mehlem','wiese','Grün & Klima',true),
('5e1b2357-2f3e-5ba1-8533-8cffd25c1400','Parklet: Sitzecke statt Parkplatz',array['Sitzplätze','Treffpunkt','Grün']::text[],array['Alle']::text[],'Ein Parkplatz wird zur kleinen Sitzecke mit Pflanzen.','[{"t": "beet", "x": 80, "y": 196, "k": 1, "f": false}, {"t": "bank", "x": 170, "y": 196, "k": 1, "f": false}, {"t": "cafe", "x": 260, "y": 198, "k": 1, "f": false}, {"t": "leute", "x": 210, "y": 196, "k": 1, "f": true}]'::jsonb,'projektteam-beispiel',50.7405,7.0955,'Nordstadt','Bonn','Straße in der Altstadt','ecke','Treffpunkt & Kultur',true),
('babae0e0-8a90-5f1d-81d3-ce5f01fca50b','Sommerkino unter Laternen',array['Kultur','Treffpunkt']::text[],array['Alle']::text[],'Ein paar Abende im Jahr Kino unter freiem Himmel, dazu Licht, damit sich alle sicher fühlen.','[{"t": "buehne", "x": 180, "y": 186, "k": 1, "f": false}, {"t": "lampe", "x": 60, "y": 200, "k": 1, "f": false}, {"t": "lampe", "x": 300, "y": 200, "k": 1, "f": true}, {"t": "leute", "x": 140, "y": 250, "k": 1, "f": false}, {"t": "leute", "x": 230, "y": 252, "k": 1, "f": true}]'::jsonb,'projektteam-beispiel',50.7275,7.076,'Endenich','Bonn','Platz im Ortskern','platz','Treffpunkt & Kultur',true),
('97d8a69f-2bae-5405-94c2-553fc76bbc63','Spielwiese mit Schaukeln',array['Spielen']::text[],array['Kinder','Familien']::text[],'Eine Wiese mit Schaukeln und Platz zum Toben.','[{"t": "schaukel", "x": 110, "y": 194, "k": 1, "f": false}, {"t": "schaukel", "x": 250, "y": 198, "k": 1, "f": true}, {"t": "baum", "x": 40, "y": 182, "k": 1, "f": false}, {"t": "bank", "x": 320, "y": 240, "k": 1, "f": true}]'::jsonb,'projektteam-beispiel',50.7135,7.1655,'Oberkassel','Beuel','Wiese im Ort','wiese','Spielen & Bewegung',true),
('161f48db-9aec-5283-9c5c-c21886401dee','Grüner Marktplatz',array['Grün','Schatten']::text[],array['Alle']::text[],'Mehr Bäume und Beete, damit der Platz im Sommer nicht so aufheizt.','[{"t": "baum", "x": 60, "y": 182, "k": 1, "f": false}, {"t": "baum", "x": 180, "y": 176, "k": 1, "f": false}, {"t": "baum", "x": 300, "y": 184, "k": 1, "f": true}, {"t": "beet", "x": 120, "y": 236, "k": 1, "f": false}, {"t": "beet", "x": 250, "y": 240, "k": 1, "f": false}]'::jsonb,'projektteam-beispiel',50.697,7.0511,'Brüser Berg','Hardtberg','Marktplatz','platz','Grün & Klima',true)
on conflict (id) do nothing;

-- Kontrolle: sollte 14 anzeigen
select count(*) as beispielideen from public.ideas_public where example;
