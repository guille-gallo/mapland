import { apiRequest } from './config'
import { getRealtimeClient } from './realtime'
import { subscribeLive } from './liveQuery'
import type { SealedLiveQuery } from '@neon/realtime/client'

/**
 * Message types
 */
export type MessageType = 'text' | 'command'
export type SenderType = 'backoffice' | 'mobile'
export type CommandType = 'call_operator'

export interface ChatMessage {
  id: string
  type: MessageType
  content?: string
  command?: {
    type: CommandType
    data?: Record<string, string>
  }
  sender: {
    id: string
    name: string
    type: SenderType
  }
  recipientId: string
  timestamp: string
}

/** @deprecated Use ChatMessage */
export type DirectMessage = ChatMessage

/**
 * Default operator phone number
 */
export const OPERATOR_PHONE_NUMBER = '+1234567890'

/**
 * Channel for messages to a specific user
 */
export const getMessageChannel = (userId: string) => `mapland:messages:${userId}`

/**
 * Channel for messages to backoffice
 */
export const BACKOFFICE_CHANNEL = 'mapland:backoffice'

type MessageCallback = (message: ChatMessage) => void

/** Row of the messages table, as delivered by the live query / API */
interface MessageRow {
  id: string
  type: MessageType
  content: string | null
  command: ChatMessage['command'] | null
  sender_id: string
  sender_name: string
  sender_type: SenderType
  recipient_id: string
  created_at: Date | string
}

const rowToChatMessage = (row: MessageRow): ChatMessage => ({
  id: row.id,
  type: row.type,
  content: row.content ?? undefined,
  command: row.command ?? undefined,
  sender: { id: row.sender_id, name: row.sender_name, type: row.sender_type },
  recipientId: row.recipient_id,
  timestamp: new Date(row.created_at).toISOString(),
})

/**
 * Service for bidirectional messaging with the backoffice.
 * Messages are stored in Neon (/api/messages) and received live via a Neon Realtime
 * live query of this user's conversation (/api/messages/live).
 */
class MessagingService {
  private stopLive: (() => void) | null = null
  private userId: string | null = null
  private userName: string | null = null
  private callbacks: Set<MessageCallback> = new Set()
  private seen = new Set<string>()

  /**
   * Initialize messaging for a user
   */
  async initialize(userId: string, userName: string): Promise<void> {
    // Cleanup existing subscription
    await this.disconnect()

    this.userId = userId
    this.userName = userName

    const client = getRealtimeClient()
    if (!client) {
      console.warn('[Messaging] Realtime not configured')
      return
    }

    console.log('[Messaging] Subscribing to conversation of:', userId)
    let initialLoaded = false

    this.stopLive = subscribeLive(
      client,
      () => apiRequest<SealedLiveQuery<MessageRow>>('POST', '/messages/live', { userId }),
      (snapshot) => {
        if (snapshot.data === undefined) return
        for (const row of snapshot.data) {
          if (this.seen.has(row.id)) continue
          this.seen.add(row.id)
          // Messages that existed before this session started are history, not new events
          if (initialLoaded) {
            const message = rowToChatMessage(row)
            console.log('[Messaging] Received:', message)
            this.callbacks.forEach(cb => cb(message))
          }
        }
        initialLoaded = true
      },
      (error) => console.warn('[Messaging] Live query fetch failed:', error.message)
    )
  }

  /**
   * Send a message to backoffice
   */
  async sendMessage(content: string): Promise<ChatMessage | null> {
    if (!this.userId || !this.userName) {
      console.warn('[Messaging] Cannot send: not initialized')
      return null
    }

    const row = await apiRequest<MessageRow>('POST', '/messages', {
      sender: { id: this.userId, name: this.userName },
      content,
    })
    // Our own message also comes back through the live query: don't notify twice
    this.seen.add(row.id)
    const message = rowToChatMessage(row)
    console.log('[Messaging] Sent to backoffice:', message)
    return message
  }

  /**
   * Add a message listener
   */
  onMessage(callback: MessageCallback): () => void {
    this.callbacks.add(callback)
    return () => this.callbacks.delete(callback)
  }

  /**
   * Stop receiving messages
   */
  async disconnect(): Promise<void> {
    this.stopLive?.()
    this.stopLive = null
    this.seen.clear()
    this.userId = null
    this.userName = null
  }

  /**
   * Get current user ID
   */
  getUserId(): string | null {
    return this.userId
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.stopLive !== null
  }
}

export const messagingService = new MessagingService()
