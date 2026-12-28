// What this server remembers, all in one KV namespace:
//
//   call:<time>:<id>    one record per tool call (tool, client, and for
//                       match_role the role and score), kept 180 days
//   intro:<time>:<id>   an intro request, waiting for a person to read it
//   limit:<day>:<hash>  intro requests per caller per day
//
// Caller addresses are never stored: the rate limit uses a hash salted with
// the date, which cannot be traced back once the day is over.

const CALL_TTL_SECONDS = 180 * 24 * 3600
const INTRO_DAILY_LIMIT = 3

const stamp = () => new Date().toISOString()
const id = () => crypto.randomUUID().slice(0, 8)

export function logCall(env, ctx, record) {
  const key = `call:${stamp()}:${id()}`
  ctx.waitUntil(env.LOG.put(key, JSON.stringify(record), { expirationTtl: CALL_TTL_SECONDS }))
}

async function callerHash(request) {
  const address = request.headers.get('CF-Connecting-IP') || 'unknown'
  const day = stamp().slice(0, 10)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day}:${address}`))
  return [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
}

/** Returns false when this caller has used today's intro allowance. */
export async function allowIntro(env, request) {
  const key = `limit:${stamp().slice(0, 10)}:${await callerHash(request)}`
  const used = Number(await env.LOG.get(key)) || 0
  if (used >= INTRO_DAILY_LIMIT) return false
  await env.LOG.put(key, String(used + 1), { expirationTtl: 2 * 24 * 3600 })
  return true
}

export async function queueIntro(env, intro) {
  const key = `intro:${stamp()}:${id()}`
  await env.LOG.put(key, JSON.stringify({ ...intro, status: 'pending', received: stamp() }))
  return key
}
