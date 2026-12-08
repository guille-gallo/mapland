import { geofencing } from './geofencing'
import { apiRequest } from './config'

// Tracking protocol types (mirrored from web)
export const LOCATION_BROADCAST_INTERVAL = 3000 // 3 seconds

export type UserStatus = 'active' | 'inactive' | 'sos'

export interface UserInfo {
  userId: string
  displayName: string
  avatar?: string
  deviceType: 'ios' | 'android' | 'web' | 'simulator'
}

export interface GeoPosition {
  latitude: number
  longitude: number
  accuracy?: number
  altitude?: number
  heading?: number
  speed?: number
}

export interface LocationPayload {
  user: UserInfo
  position: GeoPosition
  status: UserStatus
  timestamp: string
  currentZones?: Array<{
    id: string
    name: string
    zoneType: string
  }>
}

/**
 * Service for sending the user's location to the Mapland API (/api/tracking).
 * Each update is stored in Neon; the web MapView sees it live via Neon Realtime.
 */
class LocationBroadcastService {
  private userInfo: UserInfo | null = null
  private currentStatus: UserStatus = 'active'
  private isConnected = false

  /**
   * Initialize the broadcast service with user info
   */
  async initialize(userInfo: UserInfo): Promise<boolean> {
    this.userInfo = userInfo
    this.isConnected = true // set false if a request fails, true again on success
    console.log('[Broadcast] Ready')
    return true
  }

  /**
   * Send current location
   */
  async broadcastLocation(position: GeoPosition): Promise<void> {
    if (!this.userInfo) {
      console.warn('[Broadcast] Not initialized, skipping broadcast')
      return
    }

    // Get current zones for context
    const geofenceResult = geofencing.checkPoint(position.latitude, position.longitude)

    const payload: LocationPayload = {
      user: this.userInfo,
      position,
      status: this.currentStatus,
      timestamp: new Date().toISOString(),
      currentZones: geofenceResult.zones.map(z => ({
        id: z.id,
        name: z.name,
        zoneType: z.zoneType,
      })),
    }

    try {
      await apiRequest('POST', '/tracking', payload)
      this.isConnected = true
    } catch (error) {
      this.isConnected = false
      console.error('[Broadcast] Failed to send location:', error)
    }
  }

  /**
   * Update user status (active/inactive/sos)
   */
  async setStatus(status: UserStatus): Promise<void> {
    this.currentStatus = status
    if (!this.userInfo) return

    try {
      await apiRequest('PATCH', '/tracking', { userId: this.userInfo.userId, status })
      console.log(`[Broadcast] Status changed to: ${status}`)
    } catch (error) {
      console.error('[Broadcast] Failed to send status:', error)
    }
  }

  /**
   * Trigger SOS alert
   */
  async triggerSOS(): Promise<void> {
    await this.setStatus('sos')
  }

  /**
   * Cancel SOS alert
   */
  async cancelSOS(): Promise<void> {
    await this.setStatus('active')
  }

  /**
   * Stop tracking and remove this user from the map
   */
  async disconnect(): Promise<void> {
    if (this.userInfo) {
      try {
        await apiRequest('DELETE', '/tracking', { userId: this.userInfo.userId })
      } catch (error) {
        console.warn('[Broadcast] Failed to send leave:', error)
      }
    }

    this.userInfo = null
    this.isConnected = false
    this.currentStatus = 'active'

    console.log('[Broadcast] Disconnected')
  }

  /**
   * Check if the last request succeeded
   */
  getIsConnected(): boolean {
    return this.isConnected
  }

  /**
   * Get current user info
   */
  getUserInfo(): UserInfo | null {
    return this.userInfo
  }

  /**
   * Get current status
   */
  getStatus(): UserStatus {
    return this.currentStatus
  }
}

export const locationBroadcast = new LocationBroadcastService()
