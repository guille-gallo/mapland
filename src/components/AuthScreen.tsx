import { useState } from 'react'
import { authClient } from '../services/auth'

/** Sign-in screen (Google via Neon Auth) */
export default function AuthScreen() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const signIn = async () => {
    setPending(true)
    setError(null)
    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.href,
      })
      if (error) setError(error.message ?? 'Sign-in failed')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100vh', background: '#111', color: '#eee' }}>
      <div style={{ display: 'grid', gap: 16, padding: 32, background: '#1c1c1c', border: '1px solid #333', borderRadius: 12, minWidth: 280, textAlign: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Mapland</h1>
        <button
          onClick={signIn}
          disabled={pending}
          style={{ padding: '10px 16px', fontSize: 15, borderRadius: 8, border: '1px solid #444', background: '#fff', color: '#222', cursor: pending ? 'wait' : 'pointer' }}
        >
          {pending ? 'Redirecting…' : 'Sign in with Google'}
        </button>
        {error && <p role="alert" style={{ margin: 0, color: '#f87171', fontSize: 14 }}>{error}</p>}
      </div>
    </div>
  )
}
