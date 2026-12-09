-- Nachtrag 1: Neue Supabase-Projekte vergeben keine Standardrechte mehr.
-- Erlaubt das Anlegen von Ideen und Kommentaren (Lesen läuft weiter nur über die öffentlichen Ansichten).
grant insert on public.ideas, public.comments to anon, authenticated;
-- Test-Meldungen aus der Einrichtung entfernen
delete from public.reports where device like 'test-device-%';
