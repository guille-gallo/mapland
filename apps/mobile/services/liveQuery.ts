import type { LiveQuerySnapshot, RealtimeClient, SealedLiveQuery } from '@neon/realtime/client'

const RENEW_EARLY_MS = 10_000
const RETRY_MS = 1_000

/**
 * Subscribe to a live query and keep it renewed.
 * `fetchSealed` must return the SAME query each time (it is called again to renew).
 * Returns a function that stops the subscription.
 */
export function subscribeLive<Row>(
  client: RealtimeClient,
  fetchSealed: () => Promise<SealedLiveQuery<Row>>,
  onSnapshot: (snapshot: LiveQuerySnapshot<Row>) => void,
  onFetchError?: (error: Error) => void
): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let unsubscribe: (() => void) | undefined

  const schedule = (fn: () => void, delay: number) => {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(fn, Math.max(0, delay))
  }

  const start = async () => {
    let sealed: SealedLiveQuery<Row>
    try {
      sealed = await fetchSealed()
    } catch (err) {
      onFetchError?.(err instanceof Error ? err : new Error(String(err)))
      return schedule(start, RETRY_MS * 5)
    }
    if (stopped) return

    const sub = client.subscribe(sealed)
    const off = sub.onChange(onSnapshot)
    unsubscribe = () => {
      off()
      sub.unsubscribe()
    }

    const renew = async () => {
      try {
        const next = await fetchSealed()
        schedule(renew, next.expiresAt - Date.now() - RENEW_EARLY_MS)
        // A rejected renewal means the subscription errored: start over
        await sub.renew(next).catch(() => {
          unsubscribe?.()
          schedule(start, RETRY_MS)
        })
      } catch {
        schedule(renew, RETRY_MS)
      }
    }
    schedule(renew, sealed.expiresAt - Date.now() - RENEW_EARLY_MS)
  }

  start()
  return () => {
    stopped = true
    clearTimeout(timer)
    unsubscribe?.()
  }
}
