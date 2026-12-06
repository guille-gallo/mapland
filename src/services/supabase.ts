import { createClient } from '@supabase/supabase-js'

/**
 * Supabase client — used ONLY for Realtime broadcast channels (tracking/chat)
 * until those move off Supabase. Null when VITE_SUPABASE_* are not set.
 */
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey ? createClient(url, anonKey) : null

export const isSupabaseConfigured = (): boolean => supabase !== null
