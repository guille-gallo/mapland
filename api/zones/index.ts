import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getSql, setCors, FEATURE_SQL } from '../_utils/db.js'
import { getAuthUser } from '../_utils/auth.js'

/**
 * /api/zones
 *
 * GET    → all zones as a GeoJSON FeatureCollection (newest first)
 * PUT    → replace all zones with the FeatureCollection in the body; returns the saved collection
 * DELETE → delete all zones
 *
 * PUT and DELETE require a Neon Auth JWT: `Authorization: Bearer <token>`.
 */

interface FeatureRow {
  feature: unknown
}

const asCollection = (rows: FeatureRow[]) => ({
  type: 'FeatureCollection',
  features: rows.map((r) => r.feature),
})

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res, 'GET, PUT, DELETE')
  if (req.method === 'OPTIONS') return res.status(204).end()

  try {
    if ((req.method === 'PUT' || req.method === 'DELETE') && !(await getAuthUser(req))) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const sql = getSql()

    if (req.method === 'GET') {
      const rows = (await sql.query(
        `SELECT ${FEATURE_SQL} FROM zones ORDER BY created_at DESC`
      )) as FeatureRow[]
      return res.status(200).json(asCollection(rows))
    }

    if (req.method === 'PUT') {
      const features = req.body?.features
      if (!Array.isArray(features)) {
        return res.status(400).json({ error: 'Body must be a GeoJSON FeatureCollection' })
      }

      const zones = features.map((f) => {
        const p = f?.properties ?? {}
        const zoneType = p.zoneType || 'danger'
        return {
          // Boundary zones may have an empty name; others fall back to 'Unnamed Zone'
          name: zoneType === 'boundary' ? p.name || '' : p.name || 'Unnamed Zone',
          zoneType,
          message: p.message || null,
          geometry: f?.geometry,
        }
      })

      // Delete + insert atomically
      const [, inserted] = await sql.transaction([
        sql.query('DELETE FROM zones'),
        sql.query(
          `INSERT INTO zones (name, zone_type, message, geometry)
           SELECT z->>'name', z->>'zoneType', z->>'message',
                  ST_SetSRID(ST_GeomFromGeoJSON(z->'geometry'), 4326)
           FROM json_array_elements($1::json) AS z
           RETURNING ${FEATURE_SQL}`,
          [JSON.stringify(zones)]
        ),
      ])
      return res.status(200).json(asCollection(inserted as FeatureRow[]))
    }

    if (req.method === 'DELETE') {
      await sql.query('DELETE FROM zones')
      return res.status(204).end()
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    console.error('zones API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
