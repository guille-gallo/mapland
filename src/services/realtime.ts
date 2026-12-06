import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client'
import { getAuthToken } from './auth'

/** One Neon Realtime client for the whole app (subscriptions share its WebSocket) */
export const realtimeClient = createRealtimeClient({ url: import.meta.env.VITE_NEON_REALTIME_URL })

/** Row of user_locations (see db/migrations/003) */
export interface UserLocationRow {
  user_id: string
  display_name: string
  avatar: string | null
  device_type: string | null
  latitude: number
  longitude: number
  accuracy: number | null
  altitude: number | null
  heading: number | null
  speed: number | null
  status: 'active' | 'inactive' | 'sos'
  current_zones: Array<{ id: string; name: string; zoneType: string }> | null
  updated_at: Date
}

/** Row of messages (see db/migrations/003) */
export interface MessageRow {
  id: string
  type: 'text' | 'command'
  content: string | null
  command: { type: 'call_operator'; data?: Record<string, string> } | null
  sender_id: string
  sender_name: string
  sender_type: 'backoffice' | 'mobile'
  recipient_id: string
  created_at: Date
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const token = await getAuthToken()
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${path} failed with status ${res.status}`)
  return (await res.json()) as T
}

/** Sealed live query: all tracked users. Call again to renew. */
export const fetchTrackingQuery = () => post<SealedLiveQuery<UserLocationRow>>('/api/tracking/live')

/** Sealed live query: backoffice ↔ one mobile user conversation. Call again to renew. */
export const fetchConversationQuery = (userId: string) =>
  post<SealedLiveQuery<MessageRow>>('/api/messages/live', { userId })

/** Send a message from the backoffice to a mobile user */
export const sendBackofficeMessage = (message: {
  recipientId: string
  type: 'text' | 'command'
  content?: string
  command?: MessageRow['command']
}) => post<MessageRow>('/api/messages', message)
