/* =====================================================
   Kitarista offline.

   A book read in bed, on a tablet, where the wifi reaches badly or not at
   all. After one visit everything the reader needs is on the device: the
   story, the pictures, the sounds, the practice room.

   Three rules, and nothing clever:

   - The page itself (a navigation) goes to the network first, so a new
     version lands as soon as there is a connection; the cached page is the
     fallback when there is none.
   - /assets/* carry a hash in the name, so they never change under their
     own name: cache first, and only fetch what is not there yet.
   - Everything else of ours (icons, fonts, pictures, sound) is served from
     the cache and quietly refreshed in the background.

   Anything that is not a plain same-origin GET – the narrator's voice on
   /api, another site's address – is left alone.
===================================================== */

const VERSION = 'v1'
const SHELL = `kitarista-shell-${VERSION}`
const ASSETS = `kitarista-assets-${VERSION}`
const MEDIA = `kitarista-media-${VERSION}`
const MINE = [SHELL, ASSETS, MEDIA]

const PAGE = '/index.html'
// enough to open the book with nothing but the device
const PRECACHE = [PAGE, '/', '/manifest.webmanifest', '/favicon.ico']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      // one missing file must not stop the rest from being kept
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !MINE.includes(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})

/** The reader asked for it now: let them decide to stop waiting. */
self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting()
})

const keep = async (cacheName, request, response) => {
  // a 206 or an error page is not worth keeping; an opaque one cannot be read
  if (!response || !response.ok || response.type === 'opaque') return response
  const cache = await caches.open(cacheName)
  cache.put(request, response.clone())
  return response
}

/** The page: the network when there is one, the last good copy when there isn't. */
async function page(request) {
  try {
    const fresh = await fetch(request)
    if (fresh.ok) await keep(SHELL, PAGE, fresh.clone())
    return fresh
  } catch {
    return (await caches.match(PAGE)) ?? (await caches.match('/')) ?? Response.error()
  }
}

/** A hashed asset: it never changes under this name, so the cache is the truth. */
async function hashed(request) {
  const hit = await caches.match(request)
  if (hit) return hit
  return keep(ASSETS, request, await fetch(request))
}

/** Everything else of ours: answer from the cache, refresh behind the reader. */
async function quietly(request) {
  const hit = await caches.match(request)
  const live = fetch(request)
    .then((r) => keep(MEDIA, request, r))
    .catch(() => null)
  return hit ?? (await live) ?? Response.error()
}

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // the narrator's voice and anything else that is answered, not stored
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') return e.respondWith(page(request))
  if (url.pathname.startsWith('/assets/')) return e.respondWith(hashed(request))
  e.respondWith(quietly(request))
})
