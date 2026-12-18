-- Compass Horizon V2 — à exécuter une seule fois dans Supabase : SQL Editor > New query > Run.
-- Une ligne par utilisateur, contenant uniquement le bloc chiffré (illisible côté serveur).
create table if not exists public.vaults (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  blob       jsonb not null,
  rev        integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.vaults enable row level security;

-- Chaque utilisateur ne voit et ne modifie que sa propre ligne.
create policy "lecture de mon coffre"  on public.vaults for select using (auth.uid() = user_id);
create policy "création de mon coffre" on public.vaults for insert with check (auth.uid() = user_id);
create policy "mise à jour de mon coffre" on public.vaults for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "suppression de mon coffre" on public.vaults for delete using (auth.uid() = user_id);

-- Le serveur n'accepte que des blocs chiffrés.
alter table public.vaults add constraint blob_chiffre check (blob ? 'enc' and blob ? 'data' and blob ? 'iv' and blob ? 'salt');

-- Accès réservé aux utilisateurs connectés.
grant select, insert, update, delete on table public.vaults to authenticated;
revoke all on table public.vaults from anon;
