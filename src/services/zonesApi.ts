import type { Feature, FeatureCollection, Polygon } from 'geojson'
import type { ZoneType } from '../types/zone'
import { getAuthToken } from './auth'

/**
 * Zone data structure for API operations
 */
export interface ZoneData {
  id?: string
  name: string
  zoneType: ZoneType
  geometry: Polygon
  message?: string | null
  createdAt?: string
  updatedAt?: string
}

/**
 * Zone with all fields populated (from database)
 */
export interface Zone extends ZoneData {
  id: string
  createdAt: string
  updatedAt: string
}

/**
 * Response from point-in-zone check
 */
export interface PointCheckResult {
  inside: boolean
  zones: {
    id: string
    name: string
    zoneType: ZoneType
    message: string | null
  }[]
}

/**
 * Convert a GeoJSON Feature (as returned by /api/zones) to a Zone
 */
function featureToZone(feature: Feature<Polygon>): Zone {
  const p = feature.properties || {}
  return {
    id: String(feature.id),
    name: p.name,
    zoneType: p.zoneType as ZoneType,
    geometry: feature.geometry,
    message: p.message ?? null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }
}

const API_BASE = '/api/zones'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAuthToken()
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `Request failed with status ${res.status}`)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

/**
 * Convert a Zone to a GeoJSON Feature
 */
export function zoneToFeature(zone: Zone): Feature<Polygon> {
  return {
    type: 'Feature',
    id: zone.id,
    properties: {
      name: zone.name,
      zoneType: zone.zoneType,
      message: zone.message,
      createdAt: zone.createdAt,
      updatedAt: zone.updatedAt,
    },
    geometry: zone.geometry,
  }
}

/**
 * Convert a GeoJSON Feature to ZoneData for saving
 */
export function featureToZoneData(feature: Feature<Polygon>): ZoneData {
  const props = feature.properties || {}
  return {
    id: typeof feature.id === 'string' ? feature.id : undefined,
    name: props.name || 'Unnamed Zone',
    zoneType: props.zoneType || 'danger',
    geometry: feature.geometry,
    message: props.message || null,
  }
}

/**
 * Zones API service (backed by Neon via the /api/zones routes)
 */
export const zonesApi = {
  /** Zones are always served by the API routes */
  isAvailable(): boolean {
    return true
  },

  /** Fetch all zones from the database */
  async getAll(): Promise<Zone[]> {
    const fc = await request<FeatureCollection<Polygon>>('')
    return fc.features.map(featureToZone)
  },

  /** Fetch all zones as GeoJSON FeatureCollection */
  async getAllAsGeoJSON(): Promise<FeatureCollection<Polygon>> {
    return request<FeatureCollection<Polygon>>('')
  },

  /** Delete all zones */
  async deleteAll(): Promise<void> {
    await request<void>('', { method: 'DELETE' })
  },

  /**
   * Publish a FeatureCollection to the database (replaces all zones atomically)
   * Includes all zone types: danger, suggested, and boundary
   */
  async publishAll(featureCollection: FeatureCollection<Polygon>): Promise<Zone[]> {
    const fc = await request<FeatureCollection<Polygon>>('', {
      method: 'PUT',
      body: JSON.stringify(featureCollection),
    })
    return fc.features.map(featureToZone)
  },

  /** Check if a point is inside any zone (PostGIS ST_Contains) */
  async checkPoint(latitude: number, longitude: number): Promise<PointCheckResult> {
    const { inside, zones } = await request<PointCheckResult>('/check', {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude }),
    })
    return { inside, zones }
  },
}

export default zonesApi
