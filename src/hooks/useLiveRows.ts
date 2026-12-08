import { useEffect, useState } from 'react'
import type { LiveQueryState, SealedLiveQuery } from '@neon/realtime/client'
import { realtimeClient } from '../services/realtime'
import { subscribeLive } from '../services/liveQuery'

/**
 * React hook: rows of a Neon Realtime live query.
 * `key` identifies the query; change it to resubscribe (e.g. a different userId).
 * Pass key = null to stay unsubscribed.
 */
export function useLiveRows<Row>(
  key: string | null,
  fetchSealed: () => Promise<SealedLiveQuery<Row>>
): { data: readonly Row[] | undefined; status: LiveQueryState['status'] | 'idle'; error: Error | null } {
  const [state, setState] = useState<{
    key: string | null
    data: readonly Row[] | undefined
    status: LiveQueryState['status'] | 'idle'
    error: Error | null
  }>({ key, data: undefined, status: 'idle', error: null })

  useEffect(() => {
    if (key === null) return
    setState({ key, data: undefined, status: 'connecting', error: null })
    return subscribeLive(
      realtimeClient,
      fetchSealed,
      (snap) => setState({ key, data: snap.data, status: snap.status, error: snap.status === 'error' ? snap.error : null }),
      (error) => setState((s) => ({ ...s, key, error }))
    )
    // fetchSealed is derived from key by callers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Ignore rows from a previous key while the new subscription starts
  return state.key === key ? state : { data: undefined, status: key === null ? 'idle' : 'connecting', error: null }
}
