import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  calculateRepWeightedAverage,
  calculateWeightedAverageFromSets,
} from '@/lib/metrics';
import { workoutSubmissionSchema } from '@/lib/validation';
import type { ComponentScore, ExerciseId, RepFeedback } from '@/types/exercise';
import type { Json } from '@/types/database';
import type {
  ActiveWorkoutSummary,
  ExerciseSetRecord,
  RepScoreRecord,
  WorkoutSessionRecord,
} from '@/types/workout';

const LOCAL_SESSIONS_PREFIX = 'aura_fit_sessions_v1_';

function isTransientNetworkError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('timeout') ||
    lower.includes('503') ||
    lower.includes('502')
  );
}

async function withRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt === maxRetries || !isTransientNetworkError(msg)) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

export function buildLocalSessionRecord(
  userId: string,
  summary: ActiveWorkoutSummary
): WorkoutSessionRecord {
  const sessionId = crypto.randomUUID ? crypto.randomUUID() : `local_${Date.now()}`;
  const validRepScores: number[] = [];

  const sets: ExerciseSetRecord[] = summary.sets.map((setItem) => {
    const setId = crypto.randomUUID ? crypto.randomUUID() : `set_${setItem.setNumber}_${Date.now()}`;
    const validReps = setItem.reps.filter((r) => r.isValid);
    const setScores = validReps.map((r) => r.formScore);
    validRepScores.push(...setScores);

    const repScores: RepScoreRecord[] = validReps.map((rep) => ({
      id: rep.id,
      setId,
      repNumber: rep.repNumber,
      formScore: rep.formScore,
      componentScores: rep.componentScores,
      feedback: rep.feedback,
      durationMs: rep.durationMs,
      createdAt: new Date(rep.timestampMs).toISOString(),
    }));

    return {
      id: setId,
      sessionId,
      exerciseId: setItem.exerciseId,
      setNumber: setItem.setNumber,
      reps: setItem.reps.length,
      validReps: validReps.length,
      averageScore: calculateRepWeightedAverage(setScores),
      durationSeconds: setItem.durationSeconds,
      repScores,
    };
  });

  const totalReps = sets.reduce((sum, s) => sum + s.reps, 0);
  const validRepsCount = sets.reduce((sum, s) => sum + s.validReps, 0);
  const weightedAverage = calculateWeightedAverageFromSets(sets);

  return {
    id: sessionId,
    userId,
    startedAt: summary.startedAtIso,
    endedAt: summary.endedAtIso,
    durationSeconds: summary.totalDurationSeconds,
    activeDurationSeconds: summary.activeDurationSeconds,
    restDurationSeconds: summary.restDurationSeconds,
    totalReps,
    validReps: validRepsCount,
    averageScore: weightedAverage,
    bestRepScore: validRepScores.length ? Math.max(...validRepScores) : 0,
    lowestRepScore: validRepScores.length ? Math.min(...validRepScores) : 0,
    sets,
    clientSubmissionId: summary.clientSubmissionId,
  };
}

export function saveDraftToLocalCache(userId: string, session: WorkoutSessionRecord): void {
  try {
    const key = `${LOCAL_SESSIONS_PREFIX}${userId}`;
    const existing = loadLocalCachedSessions(userId);
    if (existing.some((s) => s.clientSubmissionId && s.clientSubmissionId === session.clientSubmissionId)) {
      return;
    }
    const updated = [session, ...existing].slice(0, 50);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch {
    // ignore storage failure
  }
}

export function loadLocalCachedSessions(userId: string): WorkoutSessionRecord[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_SESSIONS_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WorkoutSessionRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearLocalCachedSessions(userId: string): void {
  try {
    localStorage.removeItem(`${LOCAL_SESSIONS_PREFIX}${userId}`);
  } catch {
    // ignore
  }
}

export interface SaveWorkoutResult {
  session: WorkoutSessionRecord | null;
  savedToCloud: boolean;
  duplicatePrevented: boolean;
  error: string | null;
}

export async function saveWorkoutSession(
  userId: string,
  summary: ActiveWorkoutSummary
): Promise<SaveWorkoutResult> {
  const validation = workoutSubmissionSchema.safeParse(summary);
  if (!validation.success) {
    return {
      session: null,
      savedToCloud: false,
      duplicatePrevented: false,
      error: validation.error.issues[0]?.message ?? 'Invalid workout summary',
    };
  }

  const localRecord = buildLocalSessionRecord(userId, summary);

  if (!isSupabaseConfigured()) {
    saveDraftToLocalCache(userId, localRecord);
    return {
      session: localRecord,
      savedToCloud: false,
      duplicatePrevented: false,
      error: null,
    };
  }

  const supabase = getSupabaseClient()!;

  try {
    // Prevent duplicate submission if clientSubmissionId already exists
    const existingCheck = await withRetry(async () => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id')
        .eq('client_submission_id', summary.clientSubmissionId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    });

    if (existingCheck) {
      const fullExisting = await fetchWorkoutSessionById(existingCheck.id);
      return {
        session: fullExisting ?? localRecord,
        savedToCloud: true,
        duplicatePrevented: true,
        error: null,
      };
    }

    // Insert workout session
    const insertedSession = await withRetry(async () => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .insert({
          user_id: userId,
          started_at: localRecord.startedAt,
          ended_at: localRecord.endedAt,
          duration_seconds: localRecord.durationSeconds,
          active_duration_seconds: localRecord.activeDurationSeconds,
          rest_duration_seconds: localRecord.restDurationSeconds,
          total_reps: localRecord.totalReps,
          valid_reps: localRecord.validReps,
          average_score: localRecord.averageScore,
          client_submission_id: summary.clientSubmissionId,
        })
        .select('id')
        .single();

      if (error) throw new Error(error.message);
      return data;
    });

    // Insert sets and rep_scores
    const persistedSets: ExerciseSetRecord[] = [];
    for (const setItem of localRecord.sets) {
      const insertedSet = await withRetry(async () => {
        const { data, error } = await supabase
          .from('exercise_sets')
          .insert({
            session_id: insertedSession.id,
            exercise_id: setItem.exerciseId,
            set_number: setItem.setNumber,
            reps: setItem.reps,
            valid_reps: setItem.validReps,
            average_score: setItem.averageScore,
            duration_seconds: setItem.durationSeconds,
          })
          .select('id')
          .single();

        if (error) throw new Error(error.message);
        return data;
      });

      if (setItem.repScores.length > 0) {
        const repRows = setItem.repScores.map((rep) => ({
          set_id: insertedSet.id,
          rep_number: rep.repNumber,
          form_score: rep.formScore,
          component_scores: rep.componentScores as unknown as Json,
          feedback: rep.feedback as unknown as Json,
          duration_ms: Math.round(rep.durationMs),
        }));

        await withRetry(async () => {
          const { error } = await supabase.from('rep_scores').insert(repRows);
          if (error) throw new Error(error.message);
        });
      }

      persistedSets.push({
        ...setItem,
        id: insertedSet.id,
        sessionId: insertedSession.id,
      });
    }

    const finalRecord: WorkoutSessionRecord = {
      ...localRecord,
      id: insertedSession.id,
      sets: persistedSets,
    };

    return {
      session: finalRecord,
      savedToCloud: true,
      duplicatePrevented: false,
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save workout to Supabase';
    return {
      session: localRecord,
      savedToCloud: false,
      duplicatePrevented: false,
      error: msg,
    };
  }
}

function mapDatabaseSession(row: {
  id: string;
  user_id: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  active_duration_seconds: number;
  rest_duration_seconds: number;
  total_reps: number;
  valid_reps: number;
  average_score: number;
  client_submission_id: string | null;
  exercise_sets?: Array<{
    id: string;
    session_id: string;
    exercise_id: string;
    set_number: number;
    reps: number;
    valid_reps: number;
    average_score: number;
    duration_seconds: number;
    rep_scores?: Array<{
      id: string;
      set_id: string;
      rep_number: number;
      form_score: number;
      component_scores: Json;
      feedback: Json;
      duration_ms: number;
      created_at: string;
    }>;
  }>;
}): WorkoutSessionRecord {
  const allScores: number[] = [];
  const sets: ExerciseSetRecord[] = (row.exercise_sets ?? [])
    .slice()
    .sort((a, b) => a.set_number - b.set_number)
    .map((s) => {
      const repScores: RepScoreRecord[] = (s.rep_scores ?? [])
        .slice()
        .sort((a, b) => a.rep_number - b.rep_number)
        .map((r) => {
          const score = Number(r.form_score);
          allScores.push(score);
          return {
            id: r.id,
            setId: r.set_id,
            repNumber: r.rep_number,
            formScore: score,
            componentScores: (Array.isArray(r.component_scores)
              ? r.component_scores
              : []) as unknown as ComponentScore[],
            feedback: (r.feedback && typeof r.feedback === 'object'
              ? r.feedback
              : { primaryCue: '', cues: [], strengths: [], summary: '' }) as unknown as RepFeedback,
            durationMs: r.duration_ms ?? 0,
            createdAt: r.created_at,
          };
        });

      return {
        id: s.id,
        sessionId: s.session_id,
        exerciseId: s.exercise_id as ExerciseId,
        setNumber: s.set_number,
        reps: s.reps,
        validReps: s.valid_reps,
        averageScore: Number(s.average_score),
        durationSeconds: s.duration_seconds,
        repScores,
      };
    });

  return {
    id: row.id,
    userId: row.user_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSeconds: row.duration_seconds,
    activeDurationSeconds: row.active_duration_seconds,
    restDurationSeconds: row.rest_duration_seconds,
    totalReps: row.total_reps,
    validReps: row.valid_reps,
    averageScore:
      allScores.length > 0 ? calculateRepWeightedAverage(allScores) : Number(row.average_score),
    bestRepScore: allScores.length > 0 ? Math.max(...allScores) : 0,
    lowestRepScore: allScores.length > 0 ? Math.min(...allScores) : 0,
    sets,
    clientSubmissionId: row.client_submission_id ?? undefined,
  };
}

export async function fetchUserWorkoutSessions(
  userId: string,
  limit = 60
): Promise<{ sessions: WorkoutSessionRecord[]; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return {
      sessions: loadLocalCachedSessions(userId),
      error: null,
    };
  }

  const supabase = getSupabaseClient()!;
  try {
    const { data, error } = await supabase
      .from('workout_sessions')
      .select(
        `
        id,
        user_id,
        started_at,
        ended_at,
        duration_seconds,
        active_duration_seconds,
        rest_duration_seconds,
        total_reps,
        valid_reps,
        average_score,
        client_submission_id,
        exercise_sets (
          id,
          session_id,
          exercise_id,
          set_number,
          reps,
          valid_reps,
          average_score,
          duration_seconds,
          rep_scores (
            id,
            set_id,
            rep_number,
            form_score,
            component_scores,
            feedback,
            duration_ms,
            created_at
          )
        )
      `
      )
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(limit);

    if (error) {
      return {
        sessions: [],
        error: `Could not load workout history: ${error.message}`,
      };
    }

    const mapped = (data ?? []).map((row) =>
      mapDatabaseSession(row as Parameters<typeof mapDatabaseSession>[0])
    );
    return { sessions: mapped, error: null };
  } catch (err) {
    return {
      sessions: [],
      error: err instanceof Error ? err.message : 'Network error loading workouts',
    };
  }
}

export async function fetchWorkoutSessionById(
  sessionId: string
): Promise<WorkoutSessionRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = getSupabaseClient()!;
  const { data, error } = await supabase
    .from('workout_sessions')
    .select(
      `
      id,
      user_id,
      started_at,
      ended_at,
      duration_seconds,
      active_duration_seconds,
      rest_duration_seconds,
      total_reps,
      valid_reps,
      average_score,
      client_submission_id,
      exercise_sets (
        id,
        session_id,
        exercise_id,
        set_number,
        reps,
        valid_reps,
        average_score,
        duration_seconds,
        rep_scores (
          id,
          set_id,
          rep_number,
          form_score,
          component_scores,
          feedback,
          duration_ms,
          created_at
        )
      )
    `
    )
    .eq('id', sessionId)
    .maybeSingle();

  if (error || !data) return null;
  return mapDatabaseSession(data as Parameters<typeof mapDatabaseSession>[0]);
}

export async function deleteAllUserWorkoutData(userId: string): Promise<{ error: string | null }> {
  clearLocalCachedSessions(userId);
  if (!isSupabaseConfigured()) return { error: null };
  const supabase = getSupabaseClient()!;
  const { error } = await supabase.from('workout_sessions').delete().eq('user_id', userId);
  return { error: error?.message ?? null };
}
