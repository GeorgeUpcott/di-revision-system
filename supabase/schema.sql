-- ============================================================
-- DI Revision System — Supabase Schema
-- Run this entire file in the Supabase SQL Editor
-- Project: https://supabase.com/dashboard
-- ============================================================

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- ─── Projects ─────────────────────────────────────────────────────────────────

create table if not exists projects (
  id          uuid primary key default uuid_generate_v4(),
  client_name text not null,
  project_name text not null,
  job_ref     text not null unique,
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table projects is 'Top-level DI project records';

-- ─── Revisions ────────────────────────────────────────────────────────────────

create table if not exists revisions (
  id                uuid primary key default uuid_generate_v4(),
  project_id        uuid not null references projects(id) on delete cascade,
  rev_code          text not null,                          -- e.g. P1, A, B, C
  description       text not null default '',
  bom_snapshot      jsonb,                                  -- full BOM at time of save
  bom_raw_filename  text,                                   -- original uploaded filename
  library_version   text not null default '2.1',
  status            text not null default 'draft'
                      check (status in ('draft', 'issued', 'archived')),
  parent_rev_id     uuid references revisions(id),          -- self-referencing chain
  output_path       text,                                   -- Supabase Storage URL
  analysis_result   jsonb,                                  -- cached DIAnalyzer output
  created_by        text not null default 'system',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (project_id, rev_code)                             -- no duplicate rev codes per project
);

comment on table revisions is 'Versioned revisions of a project BOM';
comment on column revisions.bom_snapshot is 'Full BOM JSON stored at time of save — immutable record';
comment on column revisions.analysis_result is 'Cached output from DIAnalyzer.analyzeProject()';

-- ─── Device Library ───────────────────────────────────────────────────────────
-- Optional: move the device library into Supabase for admin editing
-- The app currently reads from the static JSON file; this table is for future use.

create table if not exists device_library (
  id              text primary key,                         -- e.g. "crestron_am_3100_wf"
  library_version text not null default '2.1',
  label           text not null default '',
  manufacturer    text not null default '',
  model           text not null default '',
  category        text not null default '',
  zone            text not null default '',
  patterns        jsonb not null default '[]',
  inputs          jsonb not null default '[]',
  outputs         jsonb not null default '[]',
  lan_ports       jsonb not null default '[]',
  verified        boolean not null default false,
  active          boolean not null default true,
  has_transformer boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table device_library is 'Versioned DI device library — mirrors di_device_library.json';

-- ─── Indexes ──────────────────────────────────────────────────────────────────

create index if not exists idx_projects_job_ref     on projects(job_ref);
create index if not exists idx_projects_status      on projects(status);
create index if not exists idx_revisions_project_id on revisions(project_id);
create index if not exists idx_revisions_status     on revisions(status);
create index if not exists idx_revisions_parent     on revisions(parent_rev_id);

-- ─── Row Level Security ───────────────────────────────────────────────────────
-- For now, allow all operations from authenticated service role.
-- Tighten these policies when you add Supabase Auth.

alter table projects     enable row level security;
alter table revisions    enable row level security;
alter table device_library enable row level security;

-- Allow all operations via service role key (used by API routes)
create policy "service_role_all" on projects
  for all using (true) with check (true);

create policy "service_role_all" on revisions
  for all using (true) with check (true);

create policy "service_role_all" on device_library
  for all using (true) with check (true);

-- ─── Updated_at trigger ───────────────────────────────────────────────────────

create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger projects_updated_at
  before update on projects
  for each row execute function update_updated_at();

create trigger revisions_updated_at
  before update on revisions
  for each row execute function update_updated_at();

-- ─── Storage Bucket ───────────────────────────────────────────────────────────
-- Run this separately in Supabase Dashboard > Storage, or use the SQL below:

insert into storage.buckets (id, name, public)
values ('di-outputs', 'di-outputs', true)
on conflict (id) do nothing;

-- ============================================================
-- Schema setup complete.
-- Next: set environment variables in Vercel:
--   NEXT_PUBLIC_SUPABASE_URL
--   NEXT_PUBLIC_SUPABASE_ANON_KEY
--   SUPABASE_SERVICE_ROLE_KEY
-- ============================================================
