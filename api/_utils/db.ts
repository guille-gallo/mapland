import { neon } from '@neondatabase/serverless'
import type { VercelResponse } from '@vercel/node'

/** Server-side Neon SQL client (HTTP driver). Uses DATABASE_URL. */
export function getSql() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Missing DATABASE_URL environment variable')
  return neon(url)
}

export function setCors(res: VercelResponse, methods: string) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', `${methods}, OPTIONS`)
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

/** SELECT list that returns a zone as a GeoJSON Feature (json). */
export const FEATURE_SQL = `json_build_object(
  'type', 'Feature',
  'id', id,
  'properties', json_build_object(
    'name', name, 'zoneType', zone_type, 'message', message,
    'createdAt', created_at, 'updatedAt', updated_at
  ),
  'geometry', ST_AsGeoJSON(geometry)::json
) AS feature`
