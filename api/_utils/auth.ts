import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import type { VercelRequest } from '@vercel/node'

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null

/**
 * Verify the Neon Auth JWT in the Authorization header.
 * Returns the token payload (sub = user id) or null if missing/invalid.
 */
export async function getAuthUser(req: VercelRequest): Promise<JWTPayload | null> {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return null

  const jwksUrl = process.env.NEON_AUTH_JWKS_URL
  if (!jwksUrl) throw new Error('Missing NEON_AUTH_JWKS_URL environment variable')
  jwks ??= createRemoteJWKSet(new URL(jwksUrl))

  try {
    const { payload } = await jwtVerify(token, jwks)
    return payload
  } catch {
    return null
  }
}
