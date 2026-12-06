import { createAuthClient } from '@neon/auth'
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters'

/** Neon Auth (Managed Better Auth) browser client */
export const authClient = createAuthClient(import.meta.env.VITE_NEON_AUTH_URL, {
  adapter: BetterAuthReactAdapter(),
})

/** Short-lived JWT for calling protected /api routes, or null if signed out */
export async function getAuthToken(): Promise<string | null> {
  // Neon Auth puts the session JWT on session.token (from the set-auth-jwt header)
  const { data } = await authClient.getSession()
  return data?.session?.token ?? null
}
