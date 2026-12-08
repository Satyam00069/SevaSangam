-- AURA.FIT Initial Database Schema & Row Level Security
-- Target: Supabase PostgreSQL

create extension if not exists "pgcrypto";

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(trim(username)) between 2 and 40),
  height_cm numeric(5, 1) check (height_cm is null or (height_cm >= 80 and height_cm <= 260)),
  weight_kg numeric(5, 1) check (weight_kg is null or (weight_kg >= 25 and weight_kg <= 350)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- Automatically create a profile row on signup if metadata is provided
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
      split_part(new.email, '@', 1),
      'athlete'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Exercise Library (catalog & configurable scoring JSON)
create table if not exists public.exercise_library (
  id text primary key,
  name text not null,
  muscle_group text not null,
  difficulty text not null check (difficulty in ('Beginner', 'Intermediate', 'Advanced')),
  camera_view text not null,
  scoring_config jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Workout Sessions
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds >= 0),
  active_duration_seconds integer not null default 0 check (active_duration_seconds >= 0),
  rest_duration_seconds integer not null default 0 check (rest_duration_seconds >= 0),
  total_reps integer not null default 0 check (total_reps >= 0),
  valid_reps integer not null default 0 check (valid_reps >= 0 and valid_reps <= total_reps),
  average_score numeric(5, 2) not null default 0 check (average_score >= 0 and average_score <= 100),
  client_submission_id text unique,
  created_at timestamptz not null default now(),
  constraint ended_after_started check (ended_at >= started_at)
);

create index if not exists idx_workout_sessions_user_started
  on public.workout_sessions (user_id, started_at desc);

-- 4. Exercise Sets
create table if not exists public.exercise_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id text not null references public.exercise_library(id),
  set_number integer not null check (set_number >= 1),
  reps integer not null default 0 check (reps >= 0),
  valid_reps integer not null default 0 check (valid_reps >= 0 and valid_reps <= reps),
  average_score numeric(5, 2) not null default 0 check (average_score >= 0 and average_score <= 100),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  created_at timestamptz not null default now(),
  unique (session_id, exercise_id, set_number)
);

create index if not exists idx_exercise_sets_session
  on public.exercise_sets (session_id);

-- 5. Rep Scores
create table if not exists public.rep_scores (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.exercise_sets(id) on delete cascade,
  rep_number integer not null check (rep_number >= 1),
  form_score numeric(5, 2) not null check (form_score >= 0 and form_score <= 100),
  component_scores jsonb not null default '[]'::jsonb,
  feedback jsonb not null default '{}'::jsonb,
  duration_ms integer not null default 0 check (duration_ms >= 0),
  created_at timestamptz not null default now(),
  unique (set_id, rep_number)
);

create index if not exists idx_rep_scores_set
  on public.rep_scores (set_id, rep_number);

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.exercise_library enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.exercise_sets enable row level security;
alter table public.rep_scores enable row level security;

-- RLS: profiles
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can delete own profile"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- RLS: exercise_library (readable by authenticated users)
create policy "Authenticated users can read active exercises"
  on public.exercise_library for select
  to authenticated
  using (true);

-- RLS: workout_sessions
create policy "Users can view own workout sessions"
  on public.workout_sessions for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own workout sessions"
  on public.workout_sessions for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own workout sessions"
  on public.workout_sessions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own workout sessions"
  on public.workout_sessions for delete
  to authenticated
  using (auth.uid() = user_id);

-- RLS: exercise_sets (scoped via parent workout_sessions)
create policy "Users can view own exercise sets"
  on public.exercise_sets for select
  to authenticated
  using (
    exists (
      select 1 from public.workout_sessions ws
      where ws.id = exercise_sets.session_id and ws.user_id = auth.uid()
    )
  );

create policy "Users can insert own exercise sets"
  on public.exercise_sets for insert
  to authenticated
  with check (
    exists (
      select 1 from public.workout_sessions ws
      where ws.id = exercise_sets.session_id and ws.user_id = auth.uid()
    )
  );

create policy "Users can delete own exercise sets"
  on public.exercise_sets for delete
  to authenticated
  using (
    exists (
      select 1 from public.workout_sessions ws
      where ws.id = exercise_sets.session_id and ws.user_id = auth.uid()
    )
  );

-- RLS: rep_scores (scoped via parent exercise_sets -> workout_sessions)
create policy "Users can view own rep scores"
  on public.rep_scores for select
  to authenticated
  using (
    exists (
      select 1
      from public.exercise_sets es
      join public.workout_sessions ws on ws.id = es.session_id
      where es.id = rep_scores.set_id and ws.user_id = auth.uid()
    )
  );

create policy "Users can insert own rep scores"
  on public.rep_scores for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.exercise_sets es
      join public.workout_sessions ws on ws.id = es.session_id
      where es.id = rep_scores.set_id and ws.user_id = auth.uid()
    )
  );

create policy "Users can delete own rep scores"
  on public.rep_scores for delete
  to authenticated
  using (
    exists (
      select 1
      from public.exercise_sets es
      join public.workout_sessions ws on ws.id = es.session_id
      where es.id = rep_scores.set_id and ws.user_id = auth.uid()
    )
  );
