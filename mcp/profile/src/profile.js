// The profile is smalley.my/cv.json, generated from the site's data files, so
// this Worker never holds a second copy that could drift. Responses are kept
// in the edge cache for an hour.
const CACHE_SECONDS = 3600

export async function loadProfile(env, ctx) {
  const cache = caches.default
  const key = new Request(env.PROFILE_URL)
  let response = await cache.match(key)
  if (!response) {
    const fresh = await fetch(env.PROFILE_URL, { cf: { cacheTtl: CACHE_SECONDS } })
    if (!fresh.ok) throw new Error(`Profile unavailable (HTTP ${fresh.status})`)
    response = new Response(fresh.body, fresh)
    response.headers.set('Cache-Control', `public, max-age=${CACHE_SECONDS}`)
    ctx.waitUntil(cache.put(key, response.clone()))
  }
  return response.json()
}
