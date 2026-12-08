export const env = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '',
};

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(env.supabaseUrl) &&
    Boolean(env.supabaseAnonKey) &&
    !env.supabaseUrl.includes('your-project-id') &&
    !env.supabaseAnonKey.includes('your-supabase-anon-key')
  );
}
