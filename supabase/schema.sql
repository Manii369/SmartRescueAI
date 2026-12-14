-- SmartRescue AI schema for Supabase
-- This file documents the intended database structure and RLS boundary.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  organization_id uuid,
  department_id uuid,
  designation text,
  district text,
  state text,
  role text not null default 'DISASTER_AUTHORITY',
  authorization_status text not null default 'PENDING' check (authorization_status in ('PENDING','APPROVED','REJECTED','SUSPENDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.authorization_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  full_name text not null,
  official_email text not null,
  phone text not null,
  organization text not null,
  department text not null,
  designation text not null,
  employee_id text,
  district text not null,
  state text not null,
  reason text not null,
  requested_role text not null default 'DISASTER_AUTHORITY' check (requested_role in ('DISASTER_AUTHORITY','POLICE','FIRE','HOSPITAL','RESCUE_OPERATOR','GOVERNMENT_OFFICIAL','ANALYST')),
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now()
);

alter table public.authorization_requests
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.authorization_requests
  add column if not exists requested_role text not null default 'DISASTER_AUTHORITY'
  check (requested_role in ('DISASTER_AUTHORITY','POLICE','FIRE','HOSPITAL','RESCUE_OPERATOR','GOVERNMENT_OFFICIAL','ANALYST'));

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text,
  district text,
  state text,
  created_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  organization_id uuid references public.organizations(id),
  created_at timestamptz not null default now()
);

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  incident_type text not null,
  severity text not null,
  description text,
  latitude double precision not null,
  longitude double precision not null,
  status text not null default 'ACTIVE',
  estimated_people_affected integer default 0,
  reported_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.disaster_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  severity text not null,
  latitude double precision,
  longitude double precision,
  geometry jsonb,
  population_at_risk integer default 0,
  status text not null default 'ACTIVE',
  created_at timestamptz not null default now()
);

create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  beds_available integer default 0,
  icu_available integer default 0,
  status text not null default 'READY',
  created_at timestamptz not null default now()
);

create table if not exists public.rescue_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team_type text not null,
  latitude double precision not null,
  longitude double precision not null,
  status text not null default 'AVAILABLE',
  capacity integer default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.sensors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sensor_type text not null,
  latitude double precision not null,
  longitude double precision not null,
  status text not null default 'ACTIVE',
  last_reading jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sensor_readings (
  id uuid primary key default gen_random_uuid(),
  sensor_id uuid references public.sensors(id) on delete cascade,
  reading jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  severity text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.evacuation_centers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  capacity integer default 0,
  status text not null default 'READY',
  created_at timestamptz not null default now()
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  resource_type text not null,
  quantity integer default 0,
  location text,
  status text default 'AVAILABLE',
  created_at timestamptz not null default now()
);

create table if not exists public.incident_reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references public.incidents(id),
  report text not null,
  reported_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  action text not null,
  details text,
  created_at timestamptz not null default now()
);

-- NOTE: RLS policies must be created in Supabase for each table.
-- Example policy shape:
-- alter table public.incidents enable row level security;
-- create policy "authorized_access" on public.incidents
-- for select using (
--   auth.uid() is not null and (
--     exists (
--       select 1 from public.profiles p
--       where p.id = auth.uid() and p.authorization_status = 'APPROVED'
--     )
--   )
-- );
