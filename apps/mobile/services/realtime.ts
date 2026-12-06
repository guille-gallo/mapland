import { createRealtimeClient, type RealtimeClient } from '@neon/realtime/client'
import { REALTIME_URL } from './config'

/** One Neon Realtime client for the app (lazily created; null if not configured) */
let client: RealtimeClient | null = null

export function getRealtimeClient(): RealtimeClient | null {
  if (!REALTIME_URL) return null
  client ??= createRealtimeClient({ url: REALTIME_URL })
  return client
}
