import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getSql, setCors } from '../_utils/db.js'
import { getAuthUser } from '../_utils/auth.js'
import { MESSAGE_COLUMNS, type MessageRow } from '../_utils/realtime.js'

/**
 * POST /api/messages — send a chat message (replaces Supabase message broadcast channels)
 *
 * Backoffice (Neon Auth bearer token): { recipientId, type: 'text'|'command', content?, command? }
 * Mobile (no token):                   { sender: { id, name }, content }  → always to 'backoffice'
 *
 * Returns the stored message row. Recipients see it via /api/messages/live.
 */
const str = (v: unknown, max = 200) => (typeof v === 'string' && v.trim().length > 0 ? v.slice(0, max) : null)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res, 'POST')
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const body = req.body ?? {}

  try {
    const operator = await getAuthUser(req)
    let row: unknown[]

    if (operator) {
      const recipientId = str(body.recipientId)
      const type = body.type === 'command' ? 'command' : 'text'
      const content = str(body.content, 4000)
      const command = type === 'command' && body.command?.type === 'call_operator' ? body.command : null
      if (!recipientId || (type === 'text' ? !content : !command)) {
        return res.status(400).json({ error: 'Required: recipientId and content (text) or command' })
      }
      row = [type, type === 'text' ? content : null, command && JSON.stringify(command), 'backoffice', 'Operator', 'backoffice', recipientId]
    } else {
      const senderId = str(body.sender?.id)
      const senderName = str(body.sender?.name)
      const content = str(body.content, 4000)
      if (!senderId || !senderName || !content) {
        return res.status(400).json({ error: 'Required: sender { id, name } and content' })
      }
      row = ['text', content, null, senderId, senderName, 'mobile', 'backoffice']
    }

    const [message] = (await getSql().query(
      `INSERT INTO messages (type, content, command, sender_id, sender_name, sender_type, recipient_id)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
       RETURNING ${MESSAGE_COLUMNS}`,
      row
    )) as MessageRow[]
    return res.status(201).json(message)
  } catch (err) {
    console.error('messages API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
