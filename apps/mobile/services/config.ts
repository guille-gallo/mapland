import Constants from 'expo-constants'

/** Base URL of the Mapland API (the web app's /api routes) */
export const API_URL: string =
  Constants.expoConfig?.extra?.apiUrl ||
  process.env.EXPO_PUBLIC_API_URL ||
  'https://mapland.vercel.app/api'

/** Neon Realtime WebSocket URL (same value as NEON_REALTIME_URL on the server) */
export const REALTIME_URL: string | undefined =
  Constants.expoConfig?.extra?.realtimeUrl || process.env.EXPO_PUBLIC_NEON_REALTIME_URL

if (!REALTIME_URL) {
  console.warn('Missing EXPO_PUBLIC_NEON_REALTIME_URL: chat messages will not be received live.')
}

/** JSON request to the Mapland API; throws on non-2xx */
export async function apiRequest<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${path} failed with status ${res.status}`)
  return (res.status === 204 ? undefined : await res.json()) as T
}
