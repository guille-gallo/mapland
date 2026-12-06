import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchTrackingQuery, type UserLocationRow } from '../services/realtime'
import { useLiveRows } from './useLiveRows'
import {
  USER_STALE_TIMEOUT,
  USER_OFFLINE_TIMEOUT,
  type TrackedUser,
  type UserLocationFeature,
  trackedUserToFeature,
} from '../types/realtime'

interface UseRealtimeTrackingOptions {
  /** Enable/disable tracking subscription */
  enabled?: boolean
  /** Callback when a user's location updates */
  onUserUpdate?: (user: TrackedUser) => void
  /** Callback when a user goes offline */
  onUserOffline?: (userId: string) => void
}

interface UseRealtimeTrackingReturn {
  /** Map of userId -> TrackedUser */
  users: Map<string, TrackedUser>
  /** GeoJSON features for rendering on map */
  userFeatures: UserLocationFeature[]
  /** Is the live query connected? */
  isConnected: boolean
  /** Connection error, if any */
  error: Error | null
  /** Number of active users */
  activeUserCount: number
}

const rowToTrackedUser = (row: UserLocationRow, now: number): TrackedUser => ({
  user: {
    userId: row.user_id,
    displayName: row.display_name,
    avatar: row.avatar ?? undefined,
    deviceType: (row.device_type ?? undefined) as TrackedUser['user']['deviceType'],
  },
  position: {
    latitude: row.latitude,
    longitude: row.longitude,
    accuracy: row.accuracy ?? undefined,
    altitude: row.altitude ?? undefined,
    heading: row.heading ?? undefined,
    speed: row.speed ?? undefined,
  },
  status: row.status,
  lastSeen: row.updated_at,
  currentZones: row.current_zones ?? undefined,
  isStale: now - row.updated_at.getTime() > USER_STALE_TIMEOUT,
})

/**
 * Hook for live user locations (Neon Realtime live query on user_locations).
 *
 * Usage:
 * ```tsx
 * const { userFeatures, isConnected, activeUserCount } = useRealtimeTracking()
 * ```
 */
export function useRealtimeTracking(
  options: UseRealtimeTrackingOptions = {}
): UseRealtimeTrackingReturn {
  const { enabled = true, onUserUpdate, onUserOffline } = options
  const { data, status, error } = useLiveRows<UserLocationRow>(enabled ? 'tracking' : null, fetchTrackingQuery)

  // Re-evaluate stale/offline every 5s
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(id)
  }, [])

  const users = useMemo(() => {
    const map = new Map<string, TrackedUser>()
    for (const row of data ?? []) {
      if (now - row.updated_at.getTime() > USER_OFFLINE_TIMEOUT) continue
      map.set(row.user_id, rowToTrackedUser(row, now))
    }
    return map
  }, [data, now])

  // Fire onUserUpdate / onUserOffline by diffing against the previous users
  const prevRef = useRef<Map<string, TrackedUser>>(new Map())
  const callbacksRef = useRef({ onUserUpdate, onUserOffline })
  callbacksRef.current = { onUserUpdate, onUserOffline }
  useEffect(() => {
    const prev = prevRef.current
    for (const [id, user] of users) {
      if (prev.get(id)?.lastSeen.getTime() !== user.lastSeen.getTime()) callbacksRef.current.onUserUpdate?.(user)
    }
    for (const id of prev.keys()) if (!users.has(id)) callbacksRef.current.onUserOffline?.(id)
    prevRef.current = users
  }, [users])

  const userFeatures = useMemo(() => Array.from(users.values()).map(trackedUserToFeature), [users])
  const isConnected = useStableConnected(status === 'live' || status === 'stale')

  return {
    users,
    userFeatures,
    isConnected,
    error,
    activeUserCount: users.size,
  }
}

/** Debounce disconnects by 2s to avoid flicker */
function useStableConnected(connected: boolean) {
  const [stable, setStable] = useState(connected)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const update = useCallback((value: boolean) => {
    if (timer.current) clearTimeout(timer.current)
    if (value) setStable(true)
    else timer.current = setTimeout(() => setStable(false), 2000)
  }, [])
  useEffect(() => {
    update(connected)
  }, [connected, update])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  return stable
}
