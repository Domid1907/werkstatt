-- Lifestyle (Werkstatt, Rezepte, Sport, Reisen): im Supabase SQL Editor ausführen. Mehrfaches Ausführen schadet nicht.

-- 1) Tabelle für Ideen
create table if not exists public.ideas (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '',
  tags text[] not null default '{}',
  tools text not null default '',
  materials text not null default '',
  steps text not null default '',
  link text not null default '',
  photo_id text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  server_updated timestamptz not null default now()
);
create index if not exists ideas_user_server_updated on public.ideas (user_id, server_updated);

-- Zeitstempel des Servers bei jeder Änderung setzen (Grundlage für den Abgleich)
create or replace function public.ideas_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.server_updated := now(); return new; end; $$;
drop trigger if exists ideas_touch on public.ideas;
create trigger ideas_touch before insert or update on public.ideas
for each row execute function public.ideas_touch();

-- 2) Zugriffsschutz: jeder sieht und ändert nur seine eigenen Ideen
alter table public.ideas enable row level security;
grant select, insert, update, delete on public.ideas to authenticated;
drop policy if exists "eigene Ideen lesen" on public.ideas;
drop policy if exists "eigene Ideen anlegen" on public.ideas;
drop policy if exists "eigene Ideen ändern" on public.ideas;
drop policy if exists "eigene Ideen löschen" on public.ideas;
create policy "eigene Ideen lesen" on public.ideas for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Ideen anlegen" on public.ideas for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene Ideen ändern" on public.ideas for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigene Ideen löschen" on public.ideas for delete to authenticated using ((select auth.uid()) = user_id);

-- 3) Privater Foto-Speicher, ein Ordner pro Nutzer
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "eigene Fotos lesen" on storage.objects;
drop policy if exists "eigene Fotos hochladen" on storage.objects;
drop policy if exists "eigene Fotos ändern" on storage.objects;
drop policy if exists "eigene Fotos löschen" on storage.objects;
create policy "eigene Fotos lesen" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "eigene Fotos hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "eigene Fotos ändern" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "eigene Fotos löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4) Tabelle für Rezepte (Bereich "Rezepte")
create table if not exists public.recipes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '',
  ingredients text not null default '',
  steps text not null default '',
  link text not null default '',
  photo_id text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  server_updated timestamptz not null default now()
);
create index if not exists recipes_user_server_updated on public.recipes (user_id, server_updated);
drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before insert or update on public.recipes
for each row execute function public.ideas_touch();

alter table public.recipes enable row level security;
grant select, insert, update, delete on public.recipes to authenticated;
drop policy if exists "eigene Rezepte lesen" on public.recipes;
drop policy if exists "eigene Rezepte anlegen" on public.recipes;
drop policy if exists "eigene Rezepte ändern" on public.recipes;
drop policy if exists "eigene Rezepte löschen" on public.recipes;
create policy "eigene Rezepte lesen" on public.recipes for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Rezepte anlegen" on public.recipes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene Rezepte ändern" on public.recipes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigene Rezepte löschen" on public.recipes for delete to authenticated using ((select auth.uid()) = user_id);

-- 5) Tabelle für Sport (Pläne, Zirkel, Wochen-Häkchen, Ernährung). Inhalt als JSON in "data", Art in "kind".
create table if not exists public.sport (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  server_updated timestamptz not null default now()
);
create index if not exists sport_user_server_updated on public.sport (user_id, server_updated);
drop trigger if exists sport_touch on public.sport;
create trigger sport_touch before insert or update on public.sport
for each row execute function public.ideas_touch();

alter table public.sport enable row level security;
grant select, insert, update, delete on public.sport to authenticated;
drop policy if exists "eigener Sport lesen" on public.sport;
drop policy if exists "eigener Sport anlegen" on public.sport;
drop policy if exists "eigener Sport ändern" on public.sport;
drop policy if exists "eigener Sport löschen" on public.sport;
create policy "eigener Sport lesen" on public.sport for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigener Sport anlegen" on public.sport for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigener Sport ändern" on public.sport for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigener Sport löschen" on public.sport for delete to authenticated using ((select auth.uid()) = user_id);

-- 6) Tabelle für Reisen (Spots und bereiste Länder). Inhalt als JSON in "data", Art in "kind" ("spot" oder "country").
--    Ein Spot kann bis zu 6 Fotos haben, ihre IDs stehen in "photo_ids" (Dateien im Bucket "photos").
create table if not exists public.travel (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default '',
  data jsonb not null default '{}'::jsonb,
  photo_ids text[] not null default '{}',
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  server_updated timestamptz not null default now()
);
create index if not exists travel_user_server_updated on public.travel (user_id, server_updated);
drop trigger if exists travel_touch on public.travel;
create trigger travel_touch before insert or update on public.travel
for each row execute function public.ideas_touch();

alter table public.travel enable row level security;
grant select, insert, update, delete on public.travel to authenticated;
drop policy if exists "eigene Reisen lesen" on public.travel;
drop policy if exists "eigene Reisen anlegen" on public.travel;
drop policy if exists "eigene Reisen ändern" on public.travel;
drop policy if exists "eigene Reisen löschen" on public.travel;
create policy "eigene Reisen lesen" on public.travel for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Reisen anlegen" on public.travel for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene Reisen ändern" on public.travel for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigene Reisen löschen" on public.travel for delete to authenticated using ((select auth.uid()) = user_id);
