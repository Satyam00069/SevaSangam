-- Seed default exercise definitions for AURA.FIT
insert into public.exercise_library (id, name, muscle_group, difficulty, camera_view, scoring_config, is_active)
values
  (
    'squats',
    'Bodyweight Squats',
    'Quadriceps, Glutes, Core',
    'Beginner',
    'Front or 45° angle',
    '{"weights":{"depth":0.25,"kneeAlignment":0.25,"torsoControl":0.20,"tempo":0.15,"rangeOfMotion":0.15}}'::jsonb,
    true
  ),
  (
    'pushups',
    'Push-ups',
    'Chest, Shoulders, Triceps, Core',
    'Intermediate',
    'Side profile (90°)',
    '{"weights":{"bodyAlignment":0.25,"depth":0.25,"elbowMovement":0.20,"extension":0.15,"tempo":0.15}}'::jsonb,
    true
  ),
  (
    'bicep_curls',
    'Dumbbell Bicep Curls',
    'Biceps, Brachialis, Forearms',
    'Beginner',
    'Front or 45° angle',
    '{"weights":{"elbowStability":0.30,"rangeOfMotion":0.30,"torsoSwing":0.25,"tempo":0.15}}'::jsonb,
    true
  ),
  (
    'shoulder_press',
    'Overhead Shoulder Press',
    'Deltoids, Triceps, Upper Back',
    'Intermediate',
    'Front view',
    '{"weights":{"alignment":0.25,"extension":0.25,"torsoControl":0.25,"symmetry":0.25}}'::jsonb,
    false
  ),
  (
    'lunges',
    'Forward / Split Lunges',
    'Quadriceps, Glutes, Hamstrings',
    'Intermediate',
    'Side profile (90°)',
    '{"weights":{"stride":0.30,"kneeTracking":0.25,"balance":0.25,"symmetry":0.20}}'::jsonb,
    false
  )
on conflict (id) do update set
  name = excluded.name,
  muscle_group = excluded.muscle_group,
  difficulty = excluded.difficulty,
  camera_view = excluded.camera_view,
  scoring_config = excluded.scoring_config,
  is_active = excluded.is_active;
