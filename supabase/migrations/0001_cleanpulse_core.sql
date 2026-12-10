-- CleanPulse core schema (Priority 1). Apply only to the NEW Supabase project.

create extension if not exists pgcrypto;

-- ============ profiles ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role text not null default 'citizen' check (role in ('citizen','guard','moderator','administrator')),
  created_at timestamptz not null default now()
);

-- ============ neighborhoods ============
create table if not exists public.neighborhoods (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_fr text not null,
  created_at timestamptz not null default now()
);

-- ============ reports ============
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  neighborhood_id uuid references public.neighborhoods(id) on delete set null,
  description text not null check (char_length(description) between 3 and 1000),
  photo_path text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  status text not null default 'open' check (status in ('open','verified','rejected','cleaned')),
  created_at timestamptz not null default now()
);
create index if not exists reports_reporter_idx on public.reports(reporter_id);
create index if not exists reports_neighborhood_idx on public.reports(neighborhood_id);

-- ============ cleanup_proofs ============
create table if not exists public.cleanup_proofs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  photo_path text not null,
  verified boolean not null default false,
  verified_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists cleanup_proofs_report_idx on public.cleanup_proofs(report_id);
create index if not exists cleanup_proofs_submitter_idx on public.cleanup_proofs(submitted_by);
create index if not exists cleanup_proofs_verifier_idx on public.cleanup_proofs(verified_by);

-- ============ points_transactions ============
create table if not exists public.points_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  report_id uuid references public.reports(id) on delete set null,
  points integer not null check (points > 0),
  reason text not null,
  created_at timestamptz not null default now(),
  -- one award per report: prevents duplicate points
  constraint points_one_per_report unique (report_id)
);
create index if not exists points_user_idx on public.points_transactions(user_id);

-- ============ helpers ============
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

-- ============ auto-create profile on signup ============
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ award points (only trusted path) ============
-- Only moderators/admins can verify. Awards points once per report.
create or replace function public.verify_cleanup(p_proof_id uuid, p_points integer default 10)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_proof public.cleanup_proofs;
  v_report public.reports;
  v_role text;
begin
  v_role := public.current_role_name();
  if v_role not in ('moderator','administrator') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_proof from public.cleanup_proofs where id = p_proof_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_proof.verified then return; end if;

  select * into v_report from public.reports where id = v_proof.report_id;

  update public.cleanup_proofs
     set verified = true, verified_by = auth.uid()
   where id = p_proof_id;

  update public.reports set status = 'cleaned' where id = v_report.id;

  insert into public.points_transactions (user_id, report_id, points, reason)
  values (v_proof.submitted_by, v_report.id, p_points, 'verified_cleanup')
  on conflict (report_id) do nothing;
end;
$$;

revoke all on function public.verify_cleanup(uuid, integer) from public, anon;
grant execute on function public.verify_cleanup(uuid, integer) to authenticated;

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.neighborhoods enable row level security;
alter table public.reports enable row level security;
alter table public.cleanup_proofs enable row level security;
alter table public.points_transactions enable row level security;

-- profiles: read own; update own name/phone only (role is NOT updatable by users)
create policy profiles_self_read on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- neighborhoods: readable by everyone signed in; written only by admins
create policy neighborhoods_read on public.neighborhoods
  for select to authenticated using (true);
create policy neighborhoods_admin_write on public.neighborhoods
  for all to authenticated
  using (public.current_role_name() = 'administrator')
  with check (public.current_role_name() = 'administrator');

-- reports: anyone signed in reads; users create their own; moderators update status
create policy reports_read on public.reports
  for select to authenticated using (true);
create policy reports_insert_own on public.reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');
create policy reports_moderate on public.reports
  for update to authenticated
  using (public.current_role_name() in ('moderator','administrator'))
  with check (public.current_role_name() in ('moderator','administrator'));

-- cleanup_proofs: anyone signed in reads; users submit their own; no client verification
create policy proofs_read on public.cleanup_proofs
  for select to authenticated using (true);
create policy proofs_insert_own on public.cleanup_proofs
  for insert to authenticated
  with check (submitted_by = (select auth.uid()) and verified = false and verified_by is null);

-- points: users read their own only; NO insert/update/delete for clients (use verify_cleanup)
create policy points_self_read on public.points_transactions
  for select to authenticated using (user_id = (select auth.uid()));

-- ============ storage: report and proof photos ============
insert into storage.buckets (id, name, public)
values ('cleanpulse-photos', 'cleanpulse-photos', true)
on conflict (id) do nothing;

create policy photos_read on storage.objects
  for select using (bucket_id = 'cleanpulse-photos');
create policy photos_upload_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cleanpulse-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy photos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'cleanpulse-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
