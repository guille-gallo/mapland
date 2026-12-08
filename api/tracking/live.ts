import type { VercelRequest, VercelResponse } from '@vercel/node'
import { setCors } from '../_utils/db.js'
import { getAuthUser } from '../_utils/auth.js'
import { getRealtime, trackingQuery } from '../_utils/realtime.js'

/**
 * POST /api/tracking/live → sealed live query of all tracked users (backoffice only).
 * Call again to renew before `expiresAt`.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res, 'POST')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    if (!(await getAuthUser(req))) return res.status(401).json({ error: 'Unauthorized' })
    return res.status(200).json(await getRealtime().seal({ query: trackingQuery() }))
  } catch (err) {
    console.error('tracking live error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
