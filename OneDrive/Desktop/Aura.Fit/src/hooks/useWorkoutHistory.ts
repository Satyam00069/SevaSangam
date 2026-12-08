import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { fetchUserWorkoutSessions } from '@/services/workoutService';
import type { WorkoutSessionRecord } from '@/types/workout';

export function useWorkoutHistory() {
  const { user, isSupabaseReady } = useAuth();
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const effectiveUserId = user?.id ?? (!isSupabaseReady ? 'local-preview-user' : null);

  const refresh = useCallback(async () => {
    if (!effectiveUserId) {
      setSessions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await fetchUserWorkoutSessions(effectiveUserId);
    setSessions(res.sessions);
    setError(res.error);
    setLoading(false);
  }, [effectiveUserId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    sessions,
    loading,
    error,
    refresh,
    effectiveUserId,
  };
}
