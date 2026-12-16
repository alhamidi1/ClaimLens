-- ============================================================================
-- ClaimLens: Shared Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Run this in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Enums
create type public.user_role as enum ('field_agent', 'manager', 'admin');
create type public.inspection_type as enum ('check_in', 'check_out');
create type public.inspection_status as enum ('pending_review', 'approved', 'disputed');
create type public.photo_angle as enum ('front', 'rear', 'left', 'right', 'closeup');
create type public.damage_class as enum (
  'dent',
  'scratch',
  'crack',
  'glass_shatter',
  'lamp_broken',
  'tire_flat'
);
create type public.damage_severity as enum ('minor', 'moderate', 'severe');

-- 2. Profiles (synced with Supabase Auth / Google Login)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  role public.user_role not null default 'field_agent',
  created_at timestamptz not null default now()
);

-- Automatically create a profile row when a user signs up via Google Login
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Helper function to check manager/admin privileges in RLS
create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('manager', 'admin')
  );
$$;

-- 3. Vehicles
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  plate_number text not null unique,
  brand text not null,
  model text not null,
  year int,
  color text,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- 4. Inspections (Check-In & Check-Out)
create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  inspector_id uuid not null references public.profiles (id),
  inspection_type public.inspection_type not null,
  status public.inspection_status not null default 'pending_review',
  odometer_km int,
  notes text,
  ai_summary text,                -- Generated server-side via Gemini API
  manager_notes text,             -- Human-in-the-loop review notes
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. Inspection Photos
create table public.inspection_photos (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  angle public.photo_angle not null,
  storage_path text not null,     -- Path inside 'inspection-photos' bucket
  model_version text,             -- e.g., 'yolov8s-cardd-v1'
  inference_latency_ms int,
  created_at timestamptz not null default now()
);

-- 6. Damage Detections (YOLOv8 Outputs + Human-in-the-Loop Verification)
create table public.damage_detections (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.inspection_photos (id) on delete cascade,
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  damage_class public.damage_class not null,
  confidence numeric(5, 4) not null check (confidence >= 0 and confidence <= 1),
  bbox jsonb not null,            -- {"x1": ..., "y1": ..., "x2": ..., "y2": ...}
  severity public.damage_severity not null default 'minor',
  human_verified boolean not null default false,
  human_rejected boolean not null default false,
  override_notes text,
  created_at timestamptz not null default now()
);

-- Indexes for dashboard queries
create index idx_inspections_vehicle on public.inspections (vehicle_id, created_at desc);
create index idx_inspections_status on public.inspections (status);
create index idx_photos_inspection on public.inspection_photos (inspection_id);
create index idx_detections_inspection on public.damage_detections (inspection_id);

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.inspections enable row level security;
alter table public.inspection_photos enable row level security;
alter table public.damage_detections enable row level security;

-- Profiles: users read/update own profile; managers read all
create policy "Users can view own profile or managers view all"
  on public.profiles for select
  using (auth.uid() = id or public.is_manager());

create policy "Users can update own non-role profile fields"
  on public.profiles for update
  using (auth.uid() = id);

-- Vehicles: any authenticated user can read; managers can insert/update
create policy "Authenticated users can view vehicles"
  on public.vehicles for select
  using (auth.role() = 'authenticated');

create policy "Managers can manage vehicles"
  on public.vehicles for all
  using (public.is_manager());

-- Inspections: agents see/create their own; managers see/review all
create policy "Agents view own inspections and managers view all"
  on public.inspections for select
  using (inspector_id = auth.uid() or public.is_manager());

create policy "Authenticated users can create inspections"
  on public.inspections for insert
  with check (inspector_id = auth.uid());

create policy "Managers can update/review inspections"
  on public.inspections for update
  using (public.is_manager());

-- Inspection Photos: follow parent inspection access
create policy "Read photos of accessible inspections"
  on public.inspection_photos for select
  using (
    exists (
      select 1 from public.inspections i
      where i.id = inspection_id
        and (i.inspector_id = auth.uid() or public.is_manager())
    )
  );

create policy "Insert photos for own inspections"
  on public.inspection_photos for insert
  with check (
    exists (
      select 1 from public.inspections i
      where i.id = inspection_id and i.inspector_id = auth.uid()
    )
  );

-- Damage Detections: agents insert/read own; managers verify/override all
create policy "Read detections of accessible inspections"
  on public.damage_detections for select
  using (
    exists (
      select 1 from public.inspections i
      where i.id = inspection_id
        and (i.inspector_id = auth.uid() or public.is_manager())
    )
  );

create policy "Insert detections for own inspections"
  on public.damage_detections for insert
  with check (
    exists (
      select 1 from public.inspections i
      where i.id = inspection_id and i.inspector_id = auth.uid()
    )
  );

create policy "Managers can verify or override detections"
  on public.damage_detections for update
  using (public.is_manager());

-- ============================================================================
-- Storage Bucket Reminder:
-- In Supabase Dashboard -> Storage, create a bucket named: inspection-photos
-- ============================================================================

-- Prevent non-managers from escalating their own role
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('postgres', 'supabase_admin')
     and not public.is_manager() then
    raise exception 'Only managers or admins can change user roles';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
  before update on public.profiles
  for each row execute procedure public.prevent_role_escalation();

-- Storage RLS policies for inspection-photos bucket
insert into storage.buckets (id, name, public)
values ('inspection-photos', 'inspection-photos', false)
on conflict (id) do nothing;

drop policy if exists "Authenticated users can upload inspection photos" on storage.objects;
create policy "Authenticated users can upload inspection photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'inspection-photos');

drop policy if exists "Authenticated users can read inspection photos" on storage.objects;
create policy "Authenticated users can read inspection photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'inspection-photos');

drop policy if exists "Authenticated users can update own inspection photos" on storage.objects;
create policy "Authenticated users can update own inspection photos"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'inspection-photos' and owner = auth.uid());

-- Seed 5 Indonesian SMB rental vehicles
insert into public.vehicles (plate_number, brand, model, year, color, is_active)
values
  ('B 1248 KLA', 'Toyota', 'Avanza', 2023, 'Silver Metallic', true),
  ('AB 1892 CD', 'Honda', 'Brio RS', 2024, 'Phoenix Orange', true),
  ('B 9031 XTR', 'Mitsubishi', 'Xpander Cross', 2023, 'Quartz White', true),
  ('D 4421 ZQ', 'Suzuki', 'Ertiga Hybrid', 2022, 'Magma Gray', true),
  ('AB 7710 MN', 'Toyota', 'Innova Zenix', 2024, 'Attitude Black', true)
on conflict (plate_number) do nothing;
