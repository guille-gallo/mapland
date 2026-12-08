import { createRealtime, rawSql } from '@neon/realtime/server'

/**
 * Neon Realtime (live SQL queries).
 * The API seals queries with NEON_REALTIME_SECRET; clients subscribe with the sealed query.
 * Sealed queries expire after ~60s, so clients call the same endpoint again to renew.
 */

let realtime: ReturnType<typeof createRealtime> | null = null

export function getRealtime() {
  if (realtime) return realtime
  const secret = process.env.NEON_REALTIME_SECRET
  const dbUrl = process.env.DATABASE_URL
  if (!secret || !dbUrl) throw new Error('Missing NEON_REALTIME_SECRET or DATABASE_URL')
  const db = new URL(dbUrl).pathname.slice(1) // database name from the connection string
  realtime = createRealtime({ secret, db, debugMode: process.env.NODE_ENV !== 'production' })
  return realtime
}

/** Row of user_locations (as delivered to live-query subscribers) */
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

/** Row of messages */
export interface MessageRow {
  id: string
  type: 'text' | 'command'
  content: string | null
  command: { type: string; data?: Record<string, string> } | null
  sender_id: string
  sender_name: string
  sender_type: 'backoffice' | 'mobile'
  recipient_id: string
  created_at: Date
}

export const MESSAGE_COLUMNS =
  'id, type, content, command, sender_id, sender_name, sender_type, recipient_id, created_at'

/** All tracked users (clients hide stale/offline ones by updated_at) */
export const trackingQuery = () =>
  rawSql<UserLocationRow>(
    `SELECT user_id, display_name, avatar, device_type, latitude, longitude, accuracy, altitude,
            heading, speed, status, current_zones, updated_at
     FROM user_locations`
  )

/** Conversation between the backoffice and one mobile user (latest 100) */
export const conversationQuery = (userId: string) =>
  rawSql<MessageRow>(
    `SELECT ${MESSAGE_COLUMNS} FROM messages
     WHERE sender_id = $1 OR recipient_id = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [userId]
  )
