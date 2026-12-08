import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import { loginSchema, profileSchema, signupSchema } from '@/lib/validation';
import type { UserProfile } from '@/types/workout';

export interface AuthResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid login details' };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      error:
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
    };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: error.message };
  }
  return { error: null };
}

export async function signUpWithEmail(
  username: string,
  email: string,
  password: string
): Promise<AuthResult> {
  const parsed = signupSchema.safeParse({ username, email, password });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid signup details' };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      error:
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.',
    };
  }

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        username: parsed.data.username,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  // Ensure profile row exists if session is active immediately
  if (data.session && data.user) {
    await supabase.from('profiles').upsert({
      id: data.user.id,
      username: parsed.data.username,
    });
  }

  return {
    error: null,
    requiresEmailConfirmation: Boolean(data.user && !data.session),
  };
}

export async function signOutUser(): Promise<{ error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { error: null };
  const { error } = await supabase.auth.signOut();
  return { error: error?.message ?? null };
}

export async function fetchUserProfile(userId: string, fallbackName = 'Athlete'): Promise<UserProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, height_cm, weight_kg, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load profile: ${error.message}`);
  }

  if (!data) {
    // Attempt initial upsert if trigger hasn't run or was added later
    const { data: created, error: insertError } = await supabase
      .from('profiles')
      .upsert({ id: userId, username: fallbackName })
      .select('id, username, height_cm, weight_kg, created_at, updated_at')
      .single();

    if (insertError || !created) return null;
    return {
      id: created.id,
      username: created.username,
      heightCm: created.height_cm,
      weightKg: created.weight_kg,
      createdAt: created.created_at,
      updatedAt: created.updated_at,
    };
  }

  return {
    id: data.id,
    username: data.username,
    heightCm: data.height_cm,
    weightKg: data.weight_kg,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function updateUserProfile(
  userId: string,
  input: { username: string; heightCm: number | null; weightKg: number | null }
): Promise<{ profile: UserProfile | null; error: string | null }> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { profile: null, error: parsed.error.issues[0]?.message ?? 'Invalid profile values' };
  }

  if (!isSupabaseConfigured()) {
    return { profile: null, error: 'Supabase is not configured.' };
  }

  const supabase = getSupabaseClient()!;
  const { data, error } = await supabase
    .from('profiles')
    .upsert({
      id: userId,
      username: parsed.data.username,
      height_cm: parsed.data.heightCm,
      weight_kg: parsed.data.weightKg,
    })
    .select('id, username, height_cm, weight_kg, created_at, updated_at')
    .single();

  if (error || !data) {
    return { profile: null, error: error?.message ?? 'Failed to update profile' };
  }

  return {
    profile: {
      id: data.id,
      username: data.username,
      heightCm: data.height_cm,
      weightKg: data.weight_kg,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    },
    error: null,
  };
}
