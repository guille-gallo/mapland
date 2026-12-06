import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getSql, setCors } from '../_utils/db.js'

/**
 * /api/tracking — written by mobile apps (replaces the Supabase 'mapland:tracking' broadcast)
 *
 * POST   { user, position, status, currentZones } → upsert the user's latest location
 * PATCH  { userId, status }                         → change status (active/inactive/sos)
 * DELETE { userId }                                 → user left tracking
 *
 * The web backoffice sees changes live via /api/tracking/live.
 * Unauthenticated, like the previous Supabase anon-key broadcast.
 */

const STATUSES = ['active', 'inactive', 'sos']
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown, max = 200) => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res, 'POST, PATCH, DELETE')
  if (req.method === 'OPTIONS') return res.status(204).end()

  const body = req.body ?? {}

  try {
    const sql = getSql()

    if (req.method === 'POST') {
      const userId = str(body.user?.userId)
      const displayName = str(body.user?.displayName)
      const lat = num(body.position?.latitude)
      const lng = num(body.position?.longitude)
      const status = STATUSES.includes(body.status) ? body.status : 'active'
      if (!userId || !displayName || lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return res.status(400).json({ error: 'Required: user { userId, displayName }, position { latitude, longitude }' })
      }
      const p = body.position
      const zones = Array.isArray(body.currentZones) ? JSON.stringify(body.currentZones.slice(0, 50)) : null

      await sql.query(
        `INSERT INTO user_locations (user_id, display_name, avatar, device_type, latitude, longitude,
           accuracy, altitude, heading, speed, status, current_zones, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           display_name = EXCLUDED.display_name, avatar = EXCLUDED.avatar, device_type = EXCLUDED.device_type,
           latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, accuracy = EXCLUDED.accuracy,
           altitude = EXCLUDED.altitude, heading = EXCLUDED.heading, speed = EXCLUDED.speed,
           status = EXCLUDED.status, current_zones = EXCLUDED.current_zones, updated_at = NOW()`,
        [userId, displayName, str(body.user.avatar), str(body.user.deviceType, 20), lat, lng,
         num(p.accuracy), num(p.altitude), num(p.heading), num(p.speed), status, zones]
      )
      return res.status(204).end()
    }

    const userId = str(body.userId)
    if (!userId) return res.status(400).json({ error: 'Required: userId' })

    if (req.method === 'PATCH') {
      if (!STATUSES.includes(body.status)) return res.status(400).json({ error: 'Invalid status' })
      await sql.query('UPDATE user_locations SET status = $2, updated_at = NOW() WHERE user_id = $1', [userId, body.status])
      return res.status(204).end()
    }

    if (req.method === 'DELETE') {
      await sql.query('DELETE FROM user_locations WHERE user_id = $1', [userId])
      return res.status(204).end()
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    console.error('tracking API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
