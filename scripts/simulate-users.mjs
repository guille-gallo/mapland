#!/usr/bin/env node
/**
 * Simulate mobile users sending locations to /api/tracking, to test live tracking on the map.
 *
 * Usage:  pnpm simulate [baseUrl]      (default http://localhost:5173)
 *         Ctrl+C stops and removes the users. Type "sos" + Enter to toggle SOS for Alice.
 */
const BASE = (process.argv[2] || 'http://localhost:5173').replace(/\/$/, '')
const INTERVAL_MS = 3000

const users = [
  { userId: 'test-user-1', displayName: 'Alice 📱', deviceType: 'simulator', lat: 41.3807, lng: 2.1896 },
  { userId: 'test-user-2', displayName: 'Bob 🚶', deviceType: 'simulator', lat: 41.4036, lng: 2.1744 },
].map((u) => ({ ...u, heading: Math.random() * 360, status: 'active' }))

const call = async (method, path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) console.error(`[Simulator] ${method} ${path} → ${res.status} ${await res.text()}`)
}

const tick = () =>
  Promise.all(
    users.map((u) => {
      u.lat += (Math.random() - 0.5) * 0.001 // ~100m random walk
      u.lng += (Math.random() - 0.5) * 0.001
      u.heading = (u.heading + (Math.random() - 0.5) * 30 + 360) % 360
      return call('POST', '/api/tracking', {
        user: { userId: u.userId, displayName: u.displayName, deviceType: u.deviceType },
        position: { latitude: u.lat, longitude: u.lng, accuracy: 10 + Math.random() * 20, heading: u.heading, speed: 1 + Math.random() * 2 },
        status: u.status,
      })
    })
  ).then(() => console.log(`[Simulator] ${users.map((u) => `${u.displayName} ${u.lat.toFixed(5)},${u.lng.toFixed(5)} ${u.status}`).join(' | ')}`))

console.log(`[Simulator] Sending ${users.length} users to ${BASE}/api/tracking every ${INTERVAL_MS / 1000}s. Ctrl+C to stop, "sos" + Enter to toggle SOS.`)
await tick()
const timer = setInterval(tick, INTERVAL_MS)

process.stdin.on('data', (d) => {
  if (d.toString().trim() === 'sos') {
    users[0].status = users[0].status === 'sos' ? 'active' : 'sos'
    call('PATCH', '/api/tracking', { userId: users[0].userId, status: users[0].status })
  }
})

process.on('SIGINT', async () => {
  clearInterval(timer)
  await Promise.all(users.map((u) => call('DELETE', '/api/tracking', { userId: u.userId })))
  console.log('\n[Simulator] Stopped and removed simulated users')
  process.exit(0)
})
