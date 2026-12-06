import type { VercelRequest, VercelResponse } from '@vercel/node'
import { setCors } from '../_utils/db.js'
import { conversationQuery, getRealtime } from '../_utils/realtime.js'

/**
 * POST /api/messages/live { userId } → sealed live query of the conversation
 * between the backoffice and that mobile user. Call again to renew before `expiresAt`.
 *
 * Unauthenticated so the mobile app can subscribe (same exposure as the previous
 * Supabase channel `mapland:messages:{userId}`): knowing a userId grants its chat.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res, 'POST')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const userId = typeof req.body?.userId === 'string' ? req.body.userId.slice(0, 200) : ''
  if (!userId) return res.status(400).json({ error: 'Required: userId' })

  try {
    return res.status(200).json(await getRealtime().seal({ query: conversationQuery(userId) }))
  } catch (err) {
    console.error('messages live error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
