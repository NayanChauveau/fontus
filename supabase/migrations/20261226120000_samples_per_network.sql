-- One Hub'Eau sample can belong to several networks (UDI). The cache kept one row per sample
-- code, so caching network B moved the shared samples away from network A, whose snapshot then
-- showed an older "latest" sample for up to 7 days. From now on each network holds its own copy:
-- samples are keyed by (udi_code, code), measurements by (udi_code, sample_code, parameter_code).
--
-- Every release re-runs every migration: the conversion runs once, while measurements has no
-- udi_code column. It empties the analyses cache (samples, measurements and their udi:* sync
-- jobs): a 7-day cache that refills on the next visit of each network. Networks, communes,
-- parameters and norms are kept.
do $$
declare
  constraint_row record;
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'measurements'
      and column_name = 'udi_code'
  ) then
    return;
  end if;

  truncate table public.measurements, public.samples;
  delete from public.sync_jobs where scope like 'udi:%';

  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.measurements'::regclass
      and contype in ('p', 'f')
  loop
    execute format('alter table public.measurements drop constraint %I', constraint_row.conname);
  end loop;

  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.samples'::regclass
      and contype = 'p'
  loop
    execute format('alter table public.samples drop constraint %I', constraint_row.conname);
  end loop;

  alter table public.samples add primary key (udi_code, code);

  alter table public.measurements add column udi_code text not null;
  alter table public.measurements add primary key (udi_code, sample_code, parameter_code);
  alter table public.measurements
    add foreign key (udi_code, sample_code)
    references public.samples (udi_code, code)
    on delete cascade;
end
$$;
